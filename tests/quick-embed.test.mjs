import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync, mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { pathToFileURL } from 'node:url';
import { build } from 'esbuild';
import { chromium } from 'playwright';
import { unzipSync, strFromU8 } from 'fflate';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { AsciiScene, AsciiTorus } from 'asciility/react';
import { AsciiText } from 'asciility/text';
import { presets, preset } from 'asciility/presets';
import { renderText, toSvg, fonts } from 'asciility/lettering';
import { htmlFragment } from '../dist/exports.js';

let browser;
before(async () => {
  browser = await chromium.launch();
});
after(async () => {
  await browser?.close();
});
const cli = (...args) =>
  execFileSync(process.execPath, ['dist/cli.js', ...args], { encoding: 'utf8', stdio: 'pipe' });
const url = pathToFileURL(join(process.cwd(), 'playground/index.html')).href;
const pkg = JSON.parse(readFileSync('package.json', 'utf8'));

async function start(t) {
  const ctx = await browser.newContext({
    reducedMotion: 'reduce',
    acceptDownloads: true,
    viewport: { width: 320, height: 750 },
  });
  const errors = [];
  ctx.on('page', (p) => p.on('pageerror', (e) => errors.push(e.message)));
  ctx.on('request', (req) => {
    if (req.url().startsWith('http')) errors.push(req.url());
  });
  ctx.setDefaultTimeout(4000);
  t.after(async () => {
    await ctx.close();
    assert.deepEqual(errors, []);
  });
  const page = await ctx.newPage();
  await page.goto(url);
  return page;
}
async function getFile(page, id) {
  const result = page.waitForEvent('download');
  await page.click(id);
  const file = await result;
  return readFileSync(await file.path());
}

test('lettering: build-time fonts, SSR and standalone SVG agree on grid and escaping', () => {
  for (const font of fonts) assert(renderText('Type', font).length > 12);
  const art = renderText('James Lim');
  assert.equal(art.split('\n').length, 8);
  assert.equal(Math.max(...art.split('\n').map((r) => r.length)), 88);
  assert.equal(renderText('James Lim'), cli('text', 'James Lim', '--raw').trimEnd());
  assert.match(renderToStaticMarkup(h(AsciiText, { text: 'James Lim' })), /viewBox="0 0 528 88"/);
  assert.equal(toSvg({ text: 'James Lim' }), cli('text', 'James Lim').trim());
  assert.match(toSvg({ text: 'a"&<b' }), /aria-label="a&quot;&amp;&lt;b"/);
  assert.doesNotMatch(toSvg({ art: '</text><image>' }), /<image>/);
  assert.throws(() => toSvg({ art: 'hello', color: 'red;display:none' }));
  assert.throws(() => renderText('👋'), /ASCII/);
  assert.throws(() => renderText('Hi', 'bad-font'), /font/);
});
test('preset catalog and CLI are consistent, animated, deterministic and server-renderable', () => {
  assert.deepEqual(JSON.parse(cli('list', '--json')), { version: pkg.version, fonts, presets });
  for (const id of Object.keys(presets)) {
    const s = preset(id, { columns: 78 });
    assert.equal(s.render(0), s.render(0));
    assert.notEqual(s.render(0), s.render(523), id);
    for (const ms of [0, 1234, 7890]) {
      const rows = s.render(ms).split('\n');
      assert.equal(rows.length, s.height);
      assert(rows.every((r) => r.length <= s.width));
    }
    assert.match(renderToStaticMarkup(h(AsciiScene, { preset: id })), /Play animation/);
  }
  assert.match(renderToStaticMarkup(h(AsciiTorus, { interactive: true })), /Rotating ring/);
  assert.throws(() => preset('nope'), /Unknown preset/);
  assert.throws(() => preset('rain', { columns: 321 }));
});
test('CLI writes new files only and converts GIF to a portable document', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'asciility-'));
  t.after(() => rmSync(dir, { force: true, recursive: true }));
  const out = join(dir, 'clip.json');
  cli('convert', 'tests/alpha.gif', '-o', out);
  assert.deepEqual(
    JSON.parse(readFileSync(out)).frames.map((f) => f.durationMs),
    [250, 250, 250, 250],
  );
  assert.match(cli('embed', out), /application\/json/);
  assert.throws(() => cli('text', 'Hi', '-o', out), /EEXIST/);
  assert.match(cli('add', 'torus', '--interactive'), /interactive=\{true\}/);
});
test('offline wordmark and downloaded SVG agree; invalid text cannot export stale artwork', async (t) => {
  const p = await start(t);
  await p.setViewportSize({ width: 1280, height: 850 });
  await p.fill('#name', 'A');
  assert(
    await p.locator('#picture svg text').evaluateAll((rows) => {
      const canvas = document.querySelector('#canvas').getBoundingClientRect();
      return (
        rows.length > 1 &&
        rows.every((row) => {
          const rect = row.getBoundingClientRect();
          return rect.top >= canvas.top && rect.bottom <= canvas.bottom;
        })
      );
    }),
  );
  await p.fill('#name', 'James Lim');
  assert.equal(await p.locator('#info').textContent(), '88 columns × 8 rows');
  const svg = (await getFile(p, '#action')).toString();
  assert.equal(svg, toSvg({ text: 'James Lim', color: '#8aefe0' }));
  await p.click('#agent');
  assert((await p.inputValue('#task')).includes(svg));
  await p.fill('#name', '');
  assert(await p.isDisabled('#action'));
  assert.equal(await p.inputValue('#task'), '');
  await p.fill('#name', 'A < B');
  await p.selectOption('#font', 'small');
  assert.equal(await p.locator('#picture svg').getAttribute('aria-label'), 'A < B');
  await p.evaluate(() => Object.defineProperty(navigator, 'clipboard', { value: undefined }));
  await p.click('#copy');
  assert.match(await p.inputValue('#selection'), /^<svg/);
});
test('downloaded animation is self-contained, respects reduced motion, pauses and resumes at 320px', async (t) => {
  const p = await start(t);
  await p.click('#ring');
  await p.selectOption('#preset', 'waves');
  await p.waitForURL((u) => u.hash === '#waves');
  const html = (await getFile(p, '#action')).toString();
  const dest = await p.context().newPage();
  await dest.setContent(html);
  assert.equal(await dest.locator('button').textContent(), 'Play animation');
  const frame = await dest.locator('pre').textContent();
  assert.equal(frame, preset('waves', { columns: 78 }).render(0));
  await dest.locator('button').press('Enter');
  await dest.waitForFunction((txt) => document.querySelector('pre').textContent !== txt, frame);
  await dest.locator('button').press('Space');
  const frozen = await dest.locator('pre').textContent();
  await dest.waitForTimeout(130);
  assert.equal(await dest.locator('pre').textContent(), frozen);
  assert(await dest.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
});
test('standalone markup treats every clip as literal text and supports sibling embeds', async (t) => {
  const p = await start(t);
  const text = '</script><i>frame</i>';
  const embed = htmlFragment({ clip: [text] });
  await p.setContent('<!doctype html>' + embed + embed);
  assert.deepEqual(await p.locator('pre').allTextContents(), [text, text]);
  assert.equal(await p.locator('i').count(), 0);
});

async function runCode(p, code, react, files = {}) {
  const input = react
    ? `${code}\nimport {createRoot} from 'react-dom/client';createRoot(document.querySelector('main')).render(<${code.includes('function Wordmark') ? 'Wordmark' : 'AsciiArtwork'} />);`
    : code;
  const output = await build({
    bundle: true,
    write: false,
    minify: true,
    jsx: 'automatic',
    stdin: { contents: input, loader: 'tsx', resolveDir: process.cwd() },
    plugins: [
      {
        name: 'zip-files',
        setup(b) {
          b.onResolve({ filter: /^\.\/.*\.json$/ }, (args) => ({
            path: args.path.slice(2),
            namespace: 'zip',
          }));
          b.onLoad({ filter: /.*/, namespace: 'zip' }, ({ path }) => ({
            contents: files[path],
            loader: 'json',
          }));
        },
      },
    ],
  });
  const target = await p.context().newPage();
  await target.setContent('<!doctype html><main></main>');
  await target.addScriptTag({ content: output.outputFiles[0].text });
  const surface = target.locator('svg,pre').first();
  await surface.waitFor();
  assert((await surface.textContent()).trim());
  assert(await target.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await target.close();
}
for (const react of [true, false])
  test(`${react ? 'React' : 'JS'}: wordmark, preset, sample and imported copy buttons need no extra host or asset`, async (t) => {
    const p = await start(t);
    await p.click('#code');
    await p.click(react ? '#react' : '#vanilla');
    assert((await p.textContent('#install')).endsWith(`asciility-${pkg.version}.tgz`));
    await p.evaluate(() =>
      Object.defineProperty(navigator, 'clipboard', {
        value: {
          writeText: async (value) => {
            window.copied = value;
          },
        },
      }),
    );
    for (const type of ['word', 'torus', 'drift', 'custom']) {
      if (type === 'custom') await p.setInputFiles('#file', 'tests/alpha.gif');
      else await p.click({ word: '#word', torus: '#ring', drift: '#media' }[type]);
      if (type !== 'word') await p.waitForURL((u) => u.hash === '#' + type);
      await p.click('#copyagent');
      const code = await p.evaluate(() => window.copied);
      assert.equal(code, await p.inputValue('#task'));
      await runCode(p, code, react);
      assert(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    }
    await p.click('#agent');
    const agent = await p.inputValue('#task');
    assert(agent.length < 1800);
    assert(agent.includes('custom.json'));
    const files = unzipSync(await getFile(p, '#zip'));
    assert(files['custom.html']);
    assert.equal(JSON.parse(strFromU8(files['custom.json'])).frames.length, 4);
    assert.equal(strFromU8(files['AGENT.txt']), agent);
    const code = strFromU8(files[react ? 'AsciiArtwork.tsx' : 'artwork.js']);
    assert(agent.includes(code));
    await runCode(p, code, react, files);
  });
