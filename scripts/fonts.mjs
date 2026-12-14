// Compile just the printable ASCII glyphs; the browser and CLI don't need FIGlet.
import figlet from 'figlet';
import { mkdir, writeFile } from 'node:fs/promises';
const fonts = {};
for (const [id, font] of Object.entries({
  'big-money': 'Big Money-nw',
  standard: 'Standard',
  small: 'Small',
})) {
  fonts[id] = Array.from({ length: 95 }, (_, i) =>
    figlet.textSync(String.fromCharCode(32 + i), { font, horizontalLayout: 'full' }).split('\n'),
  );
}
await mkdir('dist', { recursive: true });
await writeFile(
  'dist/fonts.js',
  `// FIGlet full-width glyphs. Printable subset selected by Asciility. See THIRD_PARTY.md.\nexport const glyphs = ${JSON.stringify(fonts)};\n`,
);
