import type { Effect } from './player.js';

/** Push nearby glyphs outwards. Radius is measured in character columns. */
export function repel({
  radius = 10,
  strength = 0.8,
}: { radius?: number; strength?: number } = {}): Effect {
  if (!(radius > 0) || !Number.isFinite(radius) || !Number.isFinite(strength) || strength < 0)
    throw new RangeError('Invalid repel settings');
  return (text, { width, height, pointer }) => {
    if (!pointer || width * height > 1_000_000) return text;
    const lines = text.split('\n');
    const out = Array.from({ length: height }, () => Array<string>(width).fill(' '));
    for (let y = 0; y < lines.length; y++) {
      const row = Array.from(lines[y]!);
      for (let x = 0; x < row.length; x++) {
        const glyph = row[x]!;
        if (glyph === ' ') continue;
        const dx = x + 0.5 - pointer.x,
          dy = y + 0.5 - pointer.y;
        const distance = Math.hypot(dx, dy * 1.5);
        const weight = (strength * Math.max(0, radius - distance)) / Math.max(0.5, distance);
        const nx = Math.round(x + dx * weight),
          ny = Math.round(y + dy * weight);
        if (nx >= 0 && nx < width && ny >= 0 && ny < height) out[ny]![nx] = glyph;
      }
    }
    return out.map((row) => row.join('').trimEnd()).join('\n');
  };
}
