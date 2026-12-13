import { build } from 'esbuild';
import { readFile, writeFile } from 'node:fs/promises';
import { gzipSync } from 'node:zlib';

const read = (path) => readFile(path, 'utf8');
const {
  outputFiles: [bundle],
} = await build({
  entryPoints: ['playground/demo.js'],
  bundle: true,
  minify: true,
  write: false,
  target: 'es2022',
});
const license = await read('node_modules/asciify-engine/LICENSE');
const readCss = await read('playground/style.css');
const { name, version } = JSON.parse(await read('package.json'));
const html = (await read('playground/template.html'))
  .replace('{{tarball}}', `${name}-${version}.tgz`)
  .replace('{{version}}', version)
  .replace('/*CSS*/', () => readCss)
  .replace(
    '/*JS*/',
    () => `/*! asciify-engine\n${license}\n*/\n${bundle.text.replace(/<\/script/gi, '<\\/script')}`,
  );
await writeFile('playground/index.html', html);
const core = await build({
  entryPoints: ['dist/index.js'],
  format: 'esm',
  bundle: true,
  write: false,
  minify: true,
});
console.log(
  `Player: ${gzipSync(core.outputFiles[0].contents).length} bytes minified + gzip. Open playground/index.html.`,
);
