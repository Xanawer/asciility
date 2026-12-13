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
