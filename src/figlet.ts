import type { Typeface } from './lettering.js';

export const maxFontBytes = 2 * 1024 * 1024;

/** Read the 95 printable ASCII entries of a plain FIGfont. No filesystem,
 * registry, runtime FIGlet dependency, or optional Unicode table needed. */
export function parseFiglet(source: string, name = 'Custom'): Typeface & { source: 'figlet' } {
  if (typeof source !== 'string') throw new TypeError('Pass the contents of a .flf file as text.');
  if (source.length > maxFontBytes || new TextEncoder().encode(source).length > maxFontBytes)
    throw new RangeError('Use a font up to 2 MiB.');

  const lines = source.replace(/^\uFEFF/, '').split(/\r\n?|\n/);
  const header = lines[0]!.trimEnd().split(/[ \t]+/);
  const [signature, h, base, max, layout, comments, direction = '0'] = header;
  if (
    !/^(flf|tlf)2a\S$/.test(signature!) ||
    header.length < 6 ||
    ![h, base, max, comments].every((n) => /^\d+$/.test(n!) && Number.isSafeInteger(Number(n))) ||
    !/^-?\d+$/.test(layout!) ||
    !/^[01]$/.test(direction)
  )
    throw new Error('Invalid FIGlet header. Choose an uncompressed .flf file.');
  const hardblank = signature![5]!;
  const height = Number(h);
  if (height < 1 || height > 64)
    throw new RangeError('Use a font with 1 to 64 rows per character.');
  const start = 1 + Number(comments);
  if (start + 95 * height > lines.length)
    throw new Error('Incomplete font. Expected 95 printable ASCII entries.');

  const glyphs: string[][] = [];
  for (let i = 0; i < 95; i++) {
    const first = start + i * height;
    const rows = lines.slice(first, first + height);
    const end = rows[0]!.trimEnd().at(-1);
    const glyph = rows.map((line, row) => {
      const marked = line.trimEnd();
      // Some FIGfonts use a letter as a terminator and vary its case.
      const marker = marked.at(-1);
      if (!end || !marker || marker.toLowerCase() !== end.toLowerCase())
        throw new Error(`Missing FIGlet end mark on line ${first + row + 1}.`);
      // The last row usually has two end marks. Don't strip matching artwork.
      const count = row === height - 1 && marked.endsWith(marker + marker) ? 2 : 1;
      const value = marked.slice(0, -count).replaceAll(hardblank, ' ');
      if (value.length > 128) throw new RangeError('Use a font up to 128 columns per character.');
      if (/[\p{Cc}\p{Cf}\p{Cs}\p{M}\p{Zl}\p{Zp}\uFFFD]|[\u{10000}-\u{10FFFF}]/u.test(value))
        throw new Error(
          `Unsupported character on line ${first + row + 1}. Use UTF-8, single-cell glyphs.`,
        );
      return value;
    });
    const width = Math.max(1, ...glyph.map((row) => row.length));
    glyphs.push(glyph.map((row) => row.padEnd(width)));
  }
  const drawn = glyphs.map((rows) => rows.some((row) => row.trim()));
  if (!drawn.slice(1).some(Boolean)) throw new Error('No printable artwork found in this font.');
  // Some faces only define capitals or leave punctuation empty. Keep the
  // text legible, including the common case of a dollar-sign hardblank.
  for (let i = 1; i < 95; i++) {
    if (drawn[i]) continue;
    const char = String.fromCharCode(i + 32);
    const opposite = char === char.toUpperCase() ? char.toLowerCase() : char.toUpperCase();
    const alternate = opposite.charCodeAt(0) - 32;
    if (drawn[alternate]) glyphs[i] = glyphs[alternate]!;
    else {
      const row = Array<string>(height).fill('   ');
      row[Math.floor(height / 2)] = ` ${char} `;
      glyphs[i] = row;
    }
  }
  return {
    id: 'local',
    name,
    style: 'Imported',
    source: 'figlet',
    glyphs,
    ...(direction === '1' ? { rightToLeft: true } : {}),
  };
}
