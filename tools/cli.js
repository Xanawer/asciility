#!/usr/bin/env node
import { parseArgs } from 'node:util';
import { writeFile, readFile, stat } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { extname } from 'node:path';
import { preset, presets } from './presets.js';
import { renderText, toSvg } from './lettering.js';
import { parseFiglet, maxFontBytes } from './figlet.js';
import { parseClip } from './clip.js';
const pkg = JSON.parse(await readFile(new URL('../package.json', import.meta.url), 'utf8'));
const help = `Asciility ${pkg.version} — no install in the destination project needed for SVG or HTML
  asciility text "James Lim" [--font id | --font-file path.flf] [--color '#123456'] [-o name.svg]
  asciility text "Hi" --raw
  asciility preset torus [--interactive] [--columns 78] [-o ring.html]
  asciility add waves [-o AsciiArtwork.tsx]   Print or write a React component (needs asciility)
  asciility convert movie.mp4 [--columns 112] [-o movie.json]   Requires Playwright + Chromium
  asciility embed movie.json [--interactive] [-o movie.html]
  asciility fonts             List typeface IDs, names and styles
  asciility list [--json]
Write to stdout by default. Existing files are never overwritten.`;

async function convert(path, columns) {
  const { chromium } = await import('playwright').catch(() => {
    throw new Error(
      'Conversion needs Playwright in the current project. Install playwright and run npx playwright install chromium, or use the playground.',
    );
  });
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage();
    // ImageDecoder needs a secure context. Fulfil the only document in memory.
    await page.route('**/*', (route) =>
      route.request().url() === 'https://asciility.invalid/'
        ? route.fulfill({ contentType: 'text/html', body: '<input type="file">' })
        : route.abort(),
    );
    await page.goto('https://asciility.invalid/');
    await page.addScriptTag({ path: fileURLToPath(new URL('./converter.js', import.meta.url)) });
    await page.locator('input').setInputFiles(path);
    return await page.evaluate(
      (n) =>
        window.asciilityConverter.convertMedia(document.querySelector('input').files[0], {
          columns: n,
        }),
      columns,
    );
  } finally {
    await browser.close();
  }
}
async function main() {
  const {
    values: v,
    positionals: [command, input, ...extra],
  } = parseArgs({
    allowPositionals: true,
    options: {
      help: { type: 'boolean', short: 'h' },
      version: { type: 'boolean' },
      font: { type: 'string' },
      'font-file': { type: 'string' },
      color: { type: 'string' },
      columns: { type: 'string' },
      output: { type: 'string', short: 'o' },
      raw: { type: 'boolean' },
      json: { type: 'boolean' },
      interactive: { type: 'boolean' },
    },
  });
  if (v['font-file'] !== undefined && (command !== 'text' || v.font !== undefined))
    throw new Error('Use --font-file with text instead of --font.');
  if (v.version) return console.log(pkg.version);
  if (v.help || !command) return console.log(help);
  if (command === 'fonts') {
    const { typefaces } = await import('./typefaces.js');
    return console.log(
      Object.values(typefaces)
        .map(({ id, name, style }) => `${id}\t${name}\t${style}`)
        .join('\n'),
    );
  }
  if (command === 'list') {
    if (!v.json) return console.log(Object.keys(presets).join('\n'));
    const { fonts } = await import('./typefaces.js');
    return console.log(JSON.stringify({ version: pkg.version, fonts, presets }));
  }
  if (!['text', 'add', 'preset', 'convert', 'embed'].includes(command) || !input || extra.length)
    throw new Error(help);
  if (v.columns !== undefined && !/^[1-9]\d*$/.test(v.columns))
    throw new Error('Columns must be a positive integer.');
  if (
    v.color !== undefined &&
    !/^(?:[a-z]+|#(?:[a-f\d]{3,4}|[a-f\d]{6}|[a-f\d]{8}))$/i.test(v.color)
  )
    throw new Error('Use a named or hex color.');
  let result;
  if (command === 'text') {
    if (!input.trim()) throw new Error('Provide a non-empty name or phrase.');
    let font;
    if (v['font-file'] !== undefined) {
      const file = v['font-file'];
      const info = await stat(file);
      if (!info.isFile() || info.size > maxFontBytes)
        throw new Error('Use a .flf file up to 2 MiB.');
      font = parseFiglet(await readFile(file, 'utf8'));
    } else {
      const id = v.font ?? 'big-money';
      if (!/^[a-z0-9-]+$/.test(id))
        throw new Error(`Unknown font: ${id}. Run asciility fonts to see available IDs.`);
      try {
        ({ default: font } = await import(`./fonts/${id}.js`));
      } catch (err) {
        if (err?.code === 'ERR_MODULE_NOT_FOUND')
          throw new Error(`Unknown font: ${id}. Run asciility fonts to see available IDs.`);
        throw err;
      }
    }
    result = v.raw ? renderText(input, font) : toSvg({ text: input, font, color: v.color });
  } else if (command === 'convert') {
    if (!['.gif', '.mp4', '.webm', '.mov'].includes(extname(input).toLowerCase()))
      throw new Error('Use a GIF or video file.');
    result = JSON.stringify(await convert(input, Number(v.columns ?? 112)));
  } else {
    const { component, documentHtml } = await import('./exports.js');
    const columns = Number(v.columns ?? 78);
    const scene = { interactive: !!v.interactive, color: v.color ?? '#8aefe0' };
    if (command === 'embed') scene.clip = parseClip(JSON.parse(await readFile(input, 'utf8')));
    else {
      preset(input, { columns });
      scene.preset = input;
      scene.columns = columns;
    }
    result = command === 'add' ? component(scene) : documentHtml(scene);
  }
  if (v.output) await writeFile(v.output, result + '\n', { flag: 'wx' });
  else process.stdout.write(result + '\n');
}
main().catch((e) => {
  console.error('asciility:', e.message);
  process.exitCode = 1;
});
