import { dimension, type Generator } from './clip.js';

/** Orthographic, depth-tested torus. No WebGL, Three.js, or frame assets. */
export function torus({
  columns = 100,
  durationMs = 8000,
  fps = 24,
}: { columns?: number; durationMs?: number; fps?: number } = {}): Generator {
  if (!(durationMs > 0 && fps > 0 && Number.isFinite(fps) && Number.isFinite(durationMs)))
    throw new RangeError('Invalid torus timing');
  const width = dimension(columns, 'columns');
  if (width > 320) throw new RangeError('Use at most 320 columns');
  const height = Math.ceil(width / 2),
    tau = 2 * Math.PI;
  const ramp = '.:;-~=+!ox%#@';
  // Precompute positions and normals in object space once per instance.
  const ring = Array.from(
    { length: width * 4 },
    (_, i) => [Math.cos((i * tau) / (width * 4)), Math.sin((i * tau) / (width * 4))] as const,
  );
  const tube = Array.from(
    { length: width },
    (_, i) => [Math.cos((i * tau) / width), Math.sin((i * tau) / width)] as const,
  );
  return {
    width,
    height,
    fps,
    durationMs,
    render(ms) {
      const t = (ms * tau) / durationMs;
      const tilt = 1.05 + 0.67 * Math.sin(t),
        roll = t + 0.32;
      const ct = Math.cos(tilt),
        st = Math.sin(tilt),
        cr = Math.cos(roll),
        sr = Math.sin(roll);
      const pixels = Array<string>(width * height).fill(' ');
      const depth = new Float32Array(width * height).fill(-Infinity);
      for (const [u, v] of ring)
        for (const [c, s] of tube) {
          const radius = 0.69 + 0.31 * c;
          const x = u * radius,
            y = ct * v * radius - st * 0.31 * s,
            z = st * v * radius + ct * 0.31 * s;
          const col = Math.floor(width * (0.5 + 0.35 * (cr * x - sr * y)));
          const row = Math.floor(height * 0.5 + (width * 0.35 * (sr * x + cr * y)) / 1.5);
          const i = col + row * width;
          if (z <= depth[i]!) continue;
          depth[i] = z;
          const nx = u * c,
            ny = ct * v * c - st * s,
            nz = st * v * c + ct * s;
          const light = -0.42 * (cr * nx - sr * ny) - 0.58 * (sr * nx + cr * ny) + 0.69 * nz;
          const shade = Math.max(0, Math.min(1, 0.26 + 0.74 * light));
          pixels[i] = ramp[Math.round(shade * (ramp.length - 1))]!;
        }
      const rows = [];
      for (let i = 0; i < pixels.length; i += width)
        rows.push(
          pixels
            .slice(i, i + width)
            .join('')
            .trimEnd(),
        );
      return rows.join('\n');
    },
  };
}

export const presets = {
  torus: 'Rotating ring',
  waves: 'Silk waves',
  orbit: 'Orbit trails',
  helix: 'Double helix',
  ripple: 'Water ripples',
  terrain: 'Wireframe terrain',
  globe: 'Spinning globe',
  rain: 'Glyph rain',
  tunnel: 'Star tunnel',
  plasma: 'Plasma field',
} as const;
export type PresetName = keyof typeof presets;
export type PresetOptions = NonNullable<Parameters<typeof torus>[0]>;
const tau = 2 * Math.PI;
const ramp = ' .:-=+*#%@';
const shade = (v: number) => ramp[Math.min(9, Math.max(0, Math.floor(10 * v)))]!;
const noise = (seed: number) => {
  const n = Math.sin(seed * 119.37 + 7) * 43758;
  return n - Math.floor(n);
};

/** All presets are pure functions of time. They work in SSR and need no media files. */
export function preset(name: PresetName, options: PresetOptions = {}): Generator {
  if (!Object.hasOwn(presets, name)) throw new RangeError(`Unknown preset: ${name}`);
  if (name === 'torus') return torus(options);
  const width = dimension(options.columns ?? 80, 'columns'),
    height = Math.ceil(width / 2);
  if (width > 320) throw new RangeError('Use at most 320 columns');
  const { durationMs = 8000, fps = 20 } = options;
  if (!(durationMs > 0 && Number.isFinite(durationMs) && fps > 0 && Number.isFinite(fps)))
    throw new RangeError('Invalid preset timing');
  return {
    width,
    height,
    durationMs,
    fps,
    render(ms) {
      const phase = ms / durationMs,
        t = tau * phase;
      const cells = Array<string>(width * height).fill(' ');
      // Coordinates preserve the 3:2 cell shape across different column counts.
      function dot(x: number, y: number, c: string) {
        const col = Math.round((width - 1) / 2 + (x * width) / 2),
          row = Math.round((height - 1) / 2 + (y * width) / 3);
        if (col >= 0 && col < width && row >= 0 && row < height) cells[row * width + col] = c;
      }
      if (name === 'orbit' || name === 'globe') {
        for (let i = 0; i < (name === 'globe' ? 13 : 6); i++) {
          const a = name === 'globe' ? (i * Math.PI) / 13 + t : (i * Math.PI) / 6 + t / 2;
          for (let j = 0; j < width * 3; j++) {
            const u = (j * tau) / (width * 3);
            if (name === 'globe') {
              const x = 0.62 * Math.sin(a) * Math.cos(u),
                y = 0.62 * Math.sin(u);
              dot(
                0.94 * x + 0.34 * y,
                0.94 * y - 0.34 * x,
                shade(0.55 + 0.43 * Math.cos(a) * Math.cos(u)),
              );
            } else {
              const x = 0.81 * Math.cos(u + t * 2 + i),
                y = 0.24 * Math.sin(u + t * 2 + i);
              dot(
                Math.cos(a) * x - Math.sin(a) * y,
                0.72 * (Math.sin(a) * x + Math.cos(a) * y),
                shade(0.11 + 0.89 * Math.pow(u / tau, 4)),
              );
            }
          }
        }
      } else if (name === 'tunnel') {
        for (let i = 0; i < width * 5; i++) {
          const a = noise(i) * tau + t,
            r = (phase + noise(i + 600)) % 1;
          dot(Math.cos(a) * r * r, Math.sin(a) * r * r, shade(0.18 + r * 0.85));
        }
      } else if (name === 'rain') {
        for (let col = 0; col < width; col += 2) {
          const head = Math.floor(height * (noise(col) + phase * (1 + (col % 3))));
          const symbols = '0123456789<>*#$%{}[]';
          for (let k = 0; k < height * 0.46; k++) {
            const row = (height + head - k) % height;
            cells[row * width + col] =
              k === 0 ? '@' : symbols[Math.floor(noise(row + col * height) * symbols.length)]!;
          }
        }
      } else if (name === 'ripple' || name === 'plasma') {
        for (let row = 0; row < height; row++)
          for (let col = 0; col < width; col++) {
            const x = (2 * col - width + 1) / width,
              y = (3 * row - 1.5 * height + 1.5) / width;
            const r = Math.sqrt(x * x + y * y);
            const v =
              name === 'ripple'
                ? Math.pow((1 + Math.sin(35 * r - 4 * t)) / 2, 3) * (1 - r)
                : 0.4 +
                  0.23 *
                    (Math.cos(5 * x + t) + Math.sin(7 * y - t) + Math.cos(7 * (x + y) + 2 * t));
            cells[row * width + col] = shade(v);
          }
      } else {
        for (let col = 0; col < width; col++) {
          const x = (2 * col - width + 1) / width;
          if (name === 'helix') {
            const a = 7 * x - 2 * t,
              y = 0.42 * Math.sin(a);
            if (col % 4 === 0)
              for (let v = -Math.abs(y); v < Math.abs(y); v += 3 / width) dot(x, v, ':');
            dot(x, y, shade(0.68 + 0.32 * Math.cos(a)));
            dot(x, -y, shade(0.68 - 0.32 * Math.cos(a)));
          } else
            for (let i = 0; i < 16; i++) {
              if (name === 'terrain') {
                const d = (i + ((phase * 4) % 1)) / 16;
                const peaks =
                  Math.sin(6 * x + 5 * d + t) * 0.16 + Math.cos(10 * x - 6 * d - t) * 0.08;
                dot(x * (0.36 + 0.87 * d), -0.32 + d * 0.92 + peaks, shade(0.25 + 0.68 * d));
              } else {
                const y =
                  0.33 * Math.sin(x * 4 + t + 0.13 * i) +
                  0.09 * Math.cos(x * 7 - 2 * t) +
                  0.02 * (i - 8);
                dot(x, y, shade(0.22 + (0.7 * i) / 16));
              }
            }
        }
      }
      const lines = [];
      for (let i = 0; i < cells.length; i += width)
        lines.push(
          cells
            .slice(i, i + width)
            .join('')
            .trimEnd(),
        );
      return lines.join('\n');
    },
  };
}
