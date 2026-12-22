import { dimension, type Generator } from './clip.js';

const tau = 2 * Math.PI;
const decoder = new TextDecoder();
const toBytes = (s: string) => Uint8Array.from(s, (c) => c.charCodeAt(0));
const torusRamp = toBytes('.:;-~=+!ox%#@');
const ramp = toBytes(' .:-=+*#%@');
const rainSymbols = toBytes('0123456789<>*#$%{}[]');
const shadeCode = (v: number) => ramp[Math.min(9, Math.max(0, Math.floor(10 * v)))]!;

function formatGrid(cells: Uint8Array, width: number, height: number, rows: string[]): string {
  const full = decoder.decode(cells);
  for (let r = 0, start = 0; r < height; r++, start += width) {
    let end = start + width;
    while (end > start && cells[end - 1] === 32) end--;
    rows[r] = end > start ? full.slice(start, end) : '';
  }
  return rows.join('\n');
}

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
  const height = Math.ceil(width / 2);
  // Precompute positions and normals in object space once per instance.
  const ringLen = width * 4;
  const ringU = new Float64Array(ringLen);
  const ringV = new Float64Array(ringLen);
  for (let i = 0; i < ringLen; i++) {
    const a = (i * tau) / ringLen;
    ringU[i] = Math.cos(a);
    ringV[i] = Math.sin(a);
  }
  const tubeC = new Float64Array(width);
  const tubeS = new Float64Array(width);
  const tubeR = new Float64Array(width);
  const tubeS31 = new Float64Array(width);
  for (let i = 0; i < width; i++) {
    const a = (i * tau) / width;
    const c = Math.cos(a),
      s = Math.sin(a);
    tubeC[i] = c;
    tubeS[i] = s;
    tubeR[i] = 0.69 + 0.31 * c;
    tubeS31[i] = 0.31 * s;
  }
  const pixels = new Uint8Array(width * height);
  const depth = new Float32Array(width * height);
  const rows = new Array<string>(height);
  const halfW = width * 0.5,
    halfH = height * 0.5;
  const sx = width * 0.35,
    sy = sx / 1.5;
  const rampMax = torusRamp.length - 1;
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
      pixels.fill(32);
      depth.fill(-Infinity);
      const w0 = cr * sx,
        w1 = -sr * sx,
        h0 = sr * sy,
        h1 = cr * sy;
      const lx = -0.42 * cr - 0.58 * sr,
        ly = 0.42 * sr - 0.58 * cr,
        lz = 0.69;
      const colB = -w1 * st,
        rowB = -h1 * st,
        lightB = -ly * st + lz * ct;
      for (let ri = 0; ri < ringLen; ri++) {
        const u = ringU[ri]!,
          v = ringV[ri]!;
        const ctv = ct * v,
          stv = st * v;
        const colA = w0 * u + w1 * ctv;
        const rowA = h0 * u + h1 * ctv;
        const lightA = lx * u + ly * ctv + lz * stv;
        for (let ti = 0; ti < width; ti++) {
          const r = tubeR[ti]!,
            s31 = tubeS31[ti]!;
          const z = stv * r + ct * s31;
          const col = (halfW + colA * r + colB * s31) | 0;
          const row = (halfH + rowA * r + rowB * s31) | 0;
          const i = col + row * width;
          if (z <= depth[i]!) continue;
          depth[i] = z;
          const light = lightA * tubeC[ti]! + lightB * tubeS[ti]!;
          const shade = 0.26 + 0.74 * light;
          const idx = shade <= 0 ? 0 : shade >= 1 ? rampMax : Math.round(shade * rampMax);
          pixels[i] = torusRamp[idx]!;
        }
      }
      return formatGrid(pixels, width, height, rows);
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
  const cells = new Uint8Array(width * height);
  const rows = new Array<string>(height);
  const cx = (width - 1) / 2,
    cy = (height - 1) / 2,
    halfW = width / 2,
    thirdW = width / 3;
  // Coordinates preserve the 3:2 cell shape across different column counts.
  function dot(x: number, y: number, c: number) {
    const col = Math.round(cx + x * halfW),
      row = Math.round(cy + y * thirdW);
    if (col >= 0 && col < width && row >= 0 && row < height) cells[row * width + col] = c;
  }
  const tunnelCount = name === 'tunnel' ? width * 5 : 0;
  const tunnelBase = tunnelCount ? new Float64Array(tunnelCount) : null;
  const tunnelSeed = tunnelCount ? new Float64Array(tunnelCount) : null;
  if (tunnelBase && tunnelSeed) {
    for (let i = 0; i < tunnelCount; i++) {
      tunnelBase[i] = noise(i) * tau;
      tunnelSeed[i] = noise(i + 600);
    }
  }
  return {
    width,
    height,
    durationMs,
    fps,
    render(ms) {
      const phase = ms / durationMs,
        t = tau * phase;
      cells.fill(32);
      if (name === 'orbit' || name === 'globe') {
        const steps = width * 3;
        for (let i = 0; i < (name === 'globe' ? 13 : 6); i++) {
          const a = name === 'globe' ? (i * Math.PI) / 13 + t : (i * Math.PI) / 6 + t / 2;
          const sa = Math.sin(a),
            ca = Math.cos(a);
          for (let j = 0; j < steps; j++) {
            const u = (j * tau) / steps;
            if (name === 'globe') {
              const cu = Math.cos(u),
                x = 0.62 * sa * cu,
                y = 0.62 * Math.sin(u);
              dot(0.94 * x + 0.34 * y, 0.94 * y - 0.34 * x, shadeCode(0.55 + 0.43 * ca * cu));
            } else {
              // The orbit makes a half turn per loop. The extra half phase closes the seam.
              const ang = u + t * 2.5 + i;
              const x = 0.81 * Math.cos(ang),
                y = 0.24 * Math.sin(ang);
              const f = u / tau,
                f2 = f * f;
              dot(ca * x - sa * y, 0.72 * (sa * x + ca * y), shadeCode(0.11 + 0.89 * f2 * f2));
            }
          }
        }
      } else if (name === 'tunnel') {
        for (let i = 0; i < tunnelCount; i++) {
          const a = tunnelBase![i]! + t,
            r = (phase + tunnelSeed![i]!) % 1,
            r2 = r * r;
          dot(Math.cos(a) * r2, Math.sin(a) * r2, shadeCode(0.18 + r * 0.85));
        }
      } else if (name === 'rain') {
        const tail = height * 0.46;
        for (let col = 0; col < width; col += 2) {
          const head = Math.floor(height * (noise(col) + phase * (1 + (col % 3))));
          for (let k = 0; k < tail; k++) {
            const row = (height + head - k) % height;
            cells[row * width + col] =
              k === 0
                ? 64
                : rainSymbols[Math.floor(noise(row + col * height) * rainSymbols.length)]!;
          }
        }
      } else if (name === 'ripple' || name === 'plasma') {
        for (let row = 0; row < height; row++) {
          const y = (3 * row - 1.5 * height + 1.5) / width;
          const y2 = y * y;
          const sinY = name === 'plasma' ? Math.sin(7 * y - t) : 0;
          const rowOff = row * width;
          for (let col = 0; col < width; col++) {
            const x = (2 * col - width + 1) / width;
            let v: number;
            if (name === 'ripple') {
              const r = Math.sqrt(x * x + y2);
              const w = (1 + Math.sin(35 * r - 4 * t)) * 0.5;
              v = w * w * w * (1 - r);
            } else {
              v = 0.4 + 0.23 * (Math.cos(5 * x + t) + sinY + Math.cos(7 * (x + y) + 2 * t));
            }
            cells[rowOff + col] = shadeCode(v);
          }
        }
      } else {
        for (let col = 0; col < width; col++) {
          const x = (2 * col - width + 1) / width;
          if (name === 'helix') {
            const a = 7 * x - 2 * t,
              y = 0.42 * Math.sin(a),
              ca = 0.32 * Math.cos(a);
            if (col % 4 === 0) {
              const ay = Math.abs(y),
                step = 3 / width;
              for (let v = -ay; v < ay; v += step) dot(x, v, 58);
            }
            dot(x, y, shadeCode(0.68 + ca));
            dot(x, -y, shadeCode(0.68 - ca));
          } else
            for (let i = 0; i < 16; i++) {
              if (name === 'terrain') {
                const d = (i + ((phase * 4) % 1)) / 16;
                const peaks =
                  Math.sin(6 * x + 5 * d + t) * 0.16 + Math.cos(10 * x - 6 * d - t) * 0.08;
                dot(x * (0.36 + 0.87 * d), -0.32 + d * 0.92 + peaks, shadeCode(0.25 + 0.68 * d));
              } else {
                const y =
                  0.33 * Math.sin(x * 4 + t + 0.13 * i) +
                  0.09 * Math.cos(x * 7 - 2 * t) +
                  0.02 * (i - 8);
                dot(x, y, shadeCode(0.22 + (0.7 * i) / 16));
              }
            }
        }
      }
      return formatGrid(cells, width, height, rows);
    },
  };
}
