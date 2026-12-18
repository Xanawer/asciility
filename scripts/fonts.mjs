// One static module per face. The player never loads lettering, and an embed
// doesn't need to import the whole type case, FIGlet, or an async font loader.
import figlet from 'figlet';
import { mkdir, writeFile, rm } from 'node:fs/promises';
import { typefaces } from './typefaces.mjs';

await rm('dist/fonts', { recursive: true, force: true });
await mkdir('dist/fonts', { recursive: true });
const ids = new Set();
const imports = [],
  entries = [],
  writes = [];
for (const [index, face] of typefaces.entries()) {
  const { id, name } = face;
  if (!/^[a-z0-9-]+$/.test(id) || ids.has(id)) throw new Error(`Invalid font ID: ${id}`);
  ids.add(id);
  const glyphs = Array.from({ length: 95 }, (_, i) => {
    const char = String.fromCharCode(32 + i);
    const rows = figlet.textSync(char, { font: name, horizontalLayout: 'full' }).split('\n');
    // Several FIGfonts use $ as their hardblank. Keep a literal dollar sign
    // visible instead of silently dropping it. Pad ragged rows to one advance.
    if (char === '$' && !rows.join('').trim()) rows[Math.floor(rows.length / 2)] = ' $ ';
    const width = Math.max(...rows.map((row) => row.length));
    if (!width || /[^ -~]/.test(rows.join('')) || (i && !rows.join('').trim()))
      throw new Error(`Invalid ${name} glyph: ${char}`);
    return rows.map((row) => row.padEnd(width));
  });
  if (glyphs.some((g) => g.length !== glyphs[0].length)) throw new Error(`Uneven height: ${name}`);
  const notice = `// ${name}. FIGlet subset prepared by Asciility, with width and hardblank fixes. See THIRD_PARTY.md.${name === 'Filter' ? ' Original author: Aaron Nolan.' : ''}`;
  writes.push(
    writeFile(
      `dist/fonts/${id}.js`,
      `${notice}\nexport default ${JSON.stringify({ ...face, glyphs })};\n`,
    ),
    writeFile(
      `dist/fonts/${id}.d.ts`,
      `declare const face: import('../lettering.js').Typeface;\nexport default face;\n`,
    ),
  );
  imports.push(`import f${index} from './fonts/${id}.js';`);
  entries.push(`${JSON.stringify(id)}: f${index}`);
}
const core = entries.slice(0, 3).map((e) => e + '.glyphs');
writes.push(
  writeFile(
    'dist/fonts.js',
    `${imports.slice(0, 3).join('\n')}\nexport const glyphs = {${core.join(', ')}};\n`,
  ),
  writeFile(
    'dist/typefaces.js',
    `${imports.join('\n')}\nexport const typefaces = {${entries.join(', ')}};\nexport const fonts = Object.keys(typefaces);\n`,
  ),
  writeFile(
    'dist/typefaces.d.ts',
    `export type FontId = ${[...ids].map((id) => JSON.stringify(id)).join(' | ')};\nexport declare const typefaces: Readonly<Record<FontId, import('./lettering.js').Typeface>>;\nexport declare const fonts: readonly FontId[];\n`,
  ),
);
await Promise.all(writes);
