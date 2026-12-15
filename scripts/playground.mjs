import { build } from 'esbuild';
import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises';
import { gzipSync } from 'node:zlib';
import { picaClip } from '../playground/pica-frames.js';

const read = (path) => readFile(path, 'utf8');
const { name, version } = JSON.parse(await read('package.json'));
const tarball = `https://xanawer.github.io/asciility/${name}-${version}.tgz`;
const {
  outputFiles: [bundle],
} = await build({
  entryPoints: ['playground/demo.js'],
  bundle: true,
  minify: true,
  write: false,
  target: 'es2022',
  define: { __TARBALL__: JSON.stringify(tarball), __VERSION__: JSON.stringify(version) },
});
// Bundle the editor typeface locally so the standalone page works offline.
const font = await readFile('playground/archivo/latin.woff2');
const readCss = (await read('playground/style.css')).replace(
  '/*ARCHIVO*/',
  font.toString('base64'),
);
const license = (await read('THIRD_PARTY.md')) + '\n' + (await read('playground/archivo/OFL.txt'));
const pages = process.argv.includes('--pages');

const html = (await read('playground/template.html'))
  .replace('/*CSS*/', () => readCss)
  .replace(
    '/*JS*/',
    () =>
      `/*! Asciility third-party notices\n${license}\n*/\n${bundle.text.replace(/<\/script/gi, '<\\/script')}`,
  );
const output = pages ? 'site' : 'playground';
if (pages) {
  // Keep copied commands in sync with the tarball the page actually serves.
  for (const file of ['README.md', 'llms.txt']) {
    if (!(await read(file)).includes(tarball)) throw new Error(`Update the package URL in ${file}`);
  }
  await mkdir(output, { recursive: true });
  await copyFile('dist/ascii-player.js', 'site/ascii-player.js');
  await copyFile('playground/drift.json', 'site/drift.json');
  await copyFile('docs/pica-press.flf', 'site/pica-press.flf');
  await writeFile('site/pica.json', JSON.stringify(picaClip()));
  await writeFile('site/.nojekyll', '');
  await copyFile('llms.txt', 'site/llms.txt');
  const { presets } = await import('asciility/presets');
  const { fonts, typefaces } = await import('asciility/fonts');
  const specimens = Object.values(typefaces).map(({ id, name, style }) => ({ id, name, style }));
  await writeFile(
    'site/catalog.json',
    JSON.stringify({ version, tarball, presets, fonts, specimens }, null, 2),
  );
}
await writeFile(`${output}/index.html`, html);
const core = await build({
  entryPoints: ['dist/index.js'],
  format: 'esm',
  bundle: true,
  write: false,
  minify: true,
});
console.log(
  `Player: ${gzipSync(core.outputFiles[0].contents).length} bytes minified + gzip. Open ${output}/index.html.`,
);
