import { build } from 'esbuild';
import { writeFile, copyFile, readFile, chmod } from 'node:fs/promises';
// Reuse the same self-contained, import-free script for the CLI and playground.
const {
  outputFiles: [js],
} = await build({
  bundle: true,
  write: false,
  minify: true,
  format: 'iife',
  target: 'es2022',
  stdin: {
    resolveDir: process.cwd(),
    contents: `import {mountScene} from './dist/embed.js';
const tag=document.currentScript;
const options=tag.previousElementSibling;
mountScene(options.previousElementSibling,JSON.parse(options.textContent));
options.remove();tag.remove();`,
  },
});
await writeFile('dist/standalone.js', `export default ${JSON.stringify(js.text)};\n`);
await copyFile('tools/exports.js', 'dist/exports.js');
await copyFile('tools/cli.js', 'dist/cli.js');
await chmod('dist/cli.js', 0o755);
await build({
  entryPoints: ['dist/convert.js'],
  bundle: true,
  globalName: 'asciilityConverter',
  target: 'es2022',
  minify: true,
  outfile: 'dist/converter.js',
  banner: {
    js: `/*! asciify-engine\n${await readFile('node_modules/asciify-engine/LICENSE', 'utf8')}\n*/`,
  },
});
