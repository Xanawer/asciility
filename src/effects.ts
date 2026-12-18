import type { Effect } from './player.js';

const astral = /[\u{10000}-\u{10ffff}]/u;

function clipTrim(line: string, width: number): string {
  if (line.length <= width) return line.trimEnd();
  if (!astral.test(line)) return line.slice(0, width).trimEnd();
  return Array.from(line).slice(0, width).join('').trimEnd();
}

/** Push nearby glyphs outwards. Radius is measured in character columns. */
export function repel({
  radius = 10,
  strength = 0.8,
}: { radius?: number; strength?: number } = {}): Effect {
  if (!(radius > 0) || !Number.isFinite(radius) || !Number.isFinite(strength) || strength < 0)
    throw new RangeError('Invalid repel settings');
  const radius2 = radius * radius;
  const reachX = Math.ceil(radius * (1 + strength)) + 2;
  const reachY = Math.ceil((radius / 1.5) * (1 + strength)) + 2;
  return (text, { width, height, pointer }) => {
    if (!pointer || width * height > 1_000_000) return text;
    const lines = text.split('\n');
    const px = pointer.x,
      py = pointer.y;
    const out = new Array<string>(height);
    if (!Number.isFinite(px) || !Number.isFinite(py) || strength === 0) {
      for (let y = 0; y < height; y++) out[y] = y < lines.length ? clipTrim(lines[y]!, width) : '';
      return out.join('\n');
    }
    const y0 = Math.max(0, Math.floor(py - reachY)),
      y1 = Math.min(height - 1, Math.ceil(py + reachY));
    const x0 = Math.max(0, Math.floor(px - reachX)),
      x1 = Math.min(width - 1, Math.ceil(px + reachX));
    if (y0 > y1 || x0 > x1) {
      for (let y = 0; y < height; y++) out[y] = y < lines.length ? clipTrim(lines[y]!, width) : '';
      return out.join('\n');
    }
    const patchH = y1 - y0 + 1,
      patchW = x1 - x0 + 1;
    const patch = Array.from({ length: patchH }, () => Array<string>(patchW).fill(' '));
    const srcY0 = Math.max(0, Math.min(y0, Math.floor(py - radius / 1.5 - 1)));
    const srcY1 = Math.min(lines.length - 1, Math.max(y1, Math.ceil(py + radius / 1.5 + 1)));
    const srcX0 = Math.max(0, Math.min(x0, Math.floor(px - radius - 1)));
    const srcX1 = Math.max(x1, Math.ceil(px + radius + 1));
    const parsedRows = new Map<number, string[]>();
    for (let y = srcY0; y <= srcY1; y++) {
      const line = lines[y]!;
      if (!line) continue;
      const isAstral = astral.test(line);
      const chars = isAstral ? Array.from(line) : null;
      if (chars && y >= y0 && y <= y1) parsedRows.set(y, chars);
      const len = chars ? chars.length : line.length;
      const dy = y + 0.5 - py;
      const dyScaled = dy * 1.5;
      const dyScaled2 = dyScaled * dyScaled;
      if (dyScaled2 >= radius2) {
        if (y < y0 || y > y1) continue;
        const target = patch[y - y0]!;
        const end = Math.min(x1 + 1, len);
        for (let x = x0; x < end; x++) {
          const glyph = chars ? chars[x]! : line[x]!;
          if (glyph !== ' ') target[x - x0] = glyph;
        }
        continue;
      }
      const end = Math.min(srcX1 + 1, len);
      for (let x = srcX0; x < end; x++) {
        const glyph = chars ? chars[x]! : line[x]!;
        if (glyph === ' ') continue;
        const dx = x + 0.5 - px;
        const dist2 = dx * dx + dyScaled2;
        if (dist2 >= radius2) {
          if (x >= x0 && x <= x1 && y >= y0 && y <= y1) patch[y - y0]![x - x0] = glyph;
          continue;
        }
        const distance = Math.sqrt(dist2);
        const weight = (strength * (radius - distance)) / (distance > 0.5 ? distance : 0.5);
        const nx = Math.round(x + dx * weight),
          ny = Math.round(y + dy * weight);
        if (nx >= x0 && nx <= x1 && ny >= y0 && ny <= y1) patch[ny - y0]![nx - x0] = glyph;
      }
    }
    const maxLine = Math.min(height, lines.length);
    for (let y = 0; y < y0; y++) out[y] = y < maxLine ? clipTrim(lines[y]!, width) : '';
    for (let y = y0; y <= y1; y++) {
      const patchStr = patch[y - y0]!.join('');
      if (y >= lines.length) {
        const trimmed = patchStr.trimEnd();
        out[y] = trimmed ? (x0 ? ' '.repeat(x0) + trimmed : trimmed) : '';
        continue;
      }
      const line = lines[y]!;
      const chars = parsedRows.get(y);
      const len = chars ? chars.length : line.length;
      const suffix =
        x1 + 1 < width && len > x1 + 1
          ? (chars ? chars.slice(x1 + 1, width).join('') : line.slice(x1 + 1, width)).trimEnd()
          : '';
      const prefix = chars ? chars.slice(0, x0).join('') : line.slice(0, x0);
      const prefixLen = Math.min(len, x0);
      if (suffix) {
        out[y] =
          (prefixLen < x0 ? prefix + ' '.repeat(x0 - prefixLen) : prefix) + patchStr + suffix;
      } else {
        const trimmed = patchStr.trimEnd();
        out[y] = trimmed
          ? (prefixLen < x0 ? prefix + ' '.repeat(x0 - prefixLen) : prefix) + trimmed
          : prefix.trimEnd();
      }
    }
    for (let y = y1 + 1; y < height; y++) out[y] = y < maxLine ? clipTrim(lines[y]!, width) : '';
    return out.join('\n');
  };
}
