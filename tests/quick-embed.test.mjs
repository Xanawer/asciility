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
import { fonts as fontIds, typefaces } from 'asciility/fonts';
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
  for (const bad of ['\x1b[31mred', 'a\0b', '\ud800', '\uffff']) {
    assert.throws(() => toSvg({ art: bad }), /control characters/);
    assert.throws(() => toSvg({ art: 'ok', label: bad }), /control characters/);
  }
  assert.match(toSvg({ art: '\tA\r\n🌕█', label: 'two\nlines' }), /🌕█/);
  assert.throws(() => renderText('👋'), /ASCII/);
  assert.throws(() => renderText('Hi', 'bad-font'), /font/);
});
test('preset catalog and CLI are consistent, animated, deterministic and server-renderable', () => {
  assert.deepEqual(JSON.parse(cli('list', '--json')), {
    version: pkg.version,
    fonts: fontIds,
    presets,
  });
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
  assert.equal(svg, toSvg({ text: 'James Lim', color: '#db3a24' }));
  await p.click('#agent');
  assert((await p.inputValue('#task')).includes(svg));
  await p.fill('#name', '');
  assert(await p.isDisabled('#action'));
  assert.equal(await p.inputValue('#task'), '');
  await p.fill('#name', 'A < B');
  await p.getByRole('radio', { name: 'Small' }).check();
  assert.deepEqual(
    await p.locator('#picture text').allTextContents(),
    renderText('A < B', 'small').split('\n').filter(Boolean),
  );
  assert.equal(await p.locator('#picture svg').getAttribute('aria-label'), 'A < B');
  await p.evaluate(() => Object.defineProperty(navigator, 'clipboard', { value: undefined }));
  await p.click('#copy');
  assert.match(await p.inputValue('#selection'), /^<svg/);
});
test('downloaded animation is self-contained, respects reduced motion, pauses and resumes at 320px', async (t) => {
  const p = await start(t);
  await p.click('#tab-ring');
  await p.getByRole('radio', { name: presets.waves }).check();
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
      else await p.click({ word: '#tab-word', torus: '#tab-ring', drift: '#tab-media' }[type]);
      if (type !== 'word') await p.waitForURL((u) => u.hash === '#' + type);
      await p.click('#copyagent');
      const code = await p.evaluate(() => window.copied);
      const shown = await p.inputValue('#task');
      if (type === 'drift' || type === 'custom') {
        const asset = type + '.json';
        assert(shown.length < 800 && shown.includes(asset));
        assert(!code.includes(asset));
        assert(await p.locator('#task').evaluate((el) => el.scrollWidth <= el.clientWidth));
        assert.equal(await p.inputValue('#frame-json'), '');
        await p.click('#frame-summary');
        await p.waitForFunction(() => !!document.querySelector('#frame-json').value);
        const frames = JSON.parse(await p.inputValue('#frame-json'));
        assert.equal(frames.frames.length, type === 'drift' ? 72 : 4);
        const files = unzipSync(await getFile(p, '#zip'));
        assert.deepEqual(JSON.parse(strFromU8(files[asset])), frames);
        assert.equal(strFromU8(files[react ? 'AsciiArtwork.tsx' : 'artwork.js']), shown);
      } else assert.equal(code, shown);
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

test('theme follows the system until chosen, persists, and never recolors the download', async (t) => {
  const p = await start(t);
  const toggle = p.getByRole('button', { name: 'Dark mode' });
  const scheme = () => p.evaluate(() => document.documentElement.dataset.theme);
  const stock = () => p.locator('#canvas').evaluate((el) => getComputedStyle(el).backgroundColor);
  const waitForTheme = (name) =>
    p.waitForFunction((name) => document.documentElement.dataset.theme === name, name);
  await p.emulateMedia({ colorScheme: 'dark' });
  await waitForTheme('dark');
  assert.equal(await toggle.getAttribute('aria-pressed'), 'true');
  assert.equal(await stock(), 'rgb(0, 0, 0)');
  await p.emulateMedia({ colorScheme: 'light' });
  await waitForTheme('light');
  assert.equal(await stock(), 'rgb(255, 255, 255)');
  await p.fill('#name', 'Press');
  const before = await getFile(p, '#action');
  await toggle.press('Enter');
  assert.equal(await scheme(), 'dark');
  assert.deepEqual(await getFile(p, '#action'), before);
  await p.reload();
  assert.equal(await scheme(), 'dark');
  assert.equal(await toggle.getAttribute('aria-pressed'), 'true');
  await p.click('#tab-ring');
  const html = await getFile(p, '#action');
  const stage = await p.locator('#picture pre').elementHandle();
  await toggle.click();
  assert.equal(await scheme(), 'light');
  assert(await stage.evaluate((el) => el.isConnected));
  assert.deepEqual(await getFile(p, '#action'), html);
  await p.reload();
  assert.equal(await scheme(), 'light');
});

test('ink choice controls proof contrast and agent guidance, independent of the app theme', async (t) => {
  const p = await start(t);
  await p.click('#agent');
  for (const [ink, stock] of [
    ['White', 'dark'],
    ['Black', 'light'],
  ]) {
    await p.getByRole('button', { name: ink, exact: true }).click();
    assert((await p.inputValue('#task')).includes(`Use a ${stock} background`));
    assert.equal(
      await p.locator('#canvas').getAttribute('data-stock'),
      stock === 'dark' ? 'black' : 'white',
    );
  }
  await p.locator('#picker').evaluate((el) => {
    el.value = '#8aefe0';
    el.dispatchEvent(new Event('input'));
  });
  assert.equal(await p.textContent('#hex'), '#8AEFE0');
  assert.equal(
    (await getFile(p, '#action')).toString(),
    toSvg({ text: 'Asciility', color: '#8aefe0' }),
  );
  await p.keyboard.press('Escape');
  assert(await p.isHidden('#prompt'));
  assert.equal(await p.evaluate(() => document.activeElement.id), 'agent');
});

test('ruler measures the artwork, leaves the feed holes clear, and fits on phones', async (t) => {
  const p = await start(t);
  for (const width of [320, 390, 560, 850, 851, 1360]) {
    await p.setViewportSize({ width, height: 816 });
    for (const text of ['A', 'Asciility', 'James Lim']) {
      await p.fill('#name', text);
      const result = await p.evaluate(() => {
        const ruler = document.querySelector('#ruler').getBoundingClientRect();
        const s = document.querySelector('#picture svg');
        const { a, e } = s.getScreenCTM();
        const left = document.querySelector('.registration i').getBoundingClientRect();
        const right = document
          .querySelector('.registration i:nth-child(2)')
          .getBoundingClientRect();
        return {
          fits: document.documentElement.scrollWidth <= innerWidth,
          accurate:
            Math.abs(ruler.left - e) < 1 && Math.abs(ruler.width - s.viewBox.baseVal.width * a) < 1,
          clear: ruler.left > left.right && ruler.right < right.left,
        };
      });
      assert.deepEqual(result, { fits: true, accurate: true, clear: true }, `${width}: ${text}`);
    }
  }
});

test('each paper bar is three character rows tall, starting at the first row', async (t) => {
  const p = await start(t);
  const bars = () =>
    p.evaluate(() => {
      const sheet = document.querySelector('#canvas');
      const { backgroundSize, backgroundPositionY } = getComputedStyle(sheet);
      const top = sheet.getBoundingClientRect().top;
      const svg = document.querySelector('#picture svg');
      const pre = document.querySelector('#picture pre');
      const box = pre?.getBoundingClientRect();
      const ctm = svg?.getScreenCTM();
      const row = box ? box.height / pre.textContent.split('\n').length : 11 * ctm.d;
      return {
        size: Math.abs(parseFloat(backgroundSize.split(' ')[1]) - row * 6) < 0.1,
        start: Math.abs(parseFloat(backgroundPositionY) - ((box?.top ?? ctm.f) - top)) < 0.5,
      };
    });
  for (const width of [320, 851, 1440]) {
    await p.setViewportSize({ width, height: 900 });
    for (const text of ['A', 'James Lim']) {
      await p.click('#tab-word');
      await p.fill('#name', text);
      assert.deepEqual(await bars(), { size: true, start: true }, `${width}: ${text}`);
    }
    await p.click('#tab-ring');
    assert.deepEqual(await bars(), { size: true, start: true }, `${width}: preset`);
  }
  await p.setViewportSize({ width: 320, height: 750 });
  await p.click('#tab-word');
  await p.click('#zoom');
  assert.deepEqual(await bars(), { size: true, start: true }, 'full size');
  // A wider window ends the full-size view and changes the artwork under it.
  await p.setViewportSize({ width: 1440, height: 900 });
  await p.waitForFunction(() => !document.querySelector('#picture.full-size'));
  assert.deepEqual(await bars(), { size: true, start: true }, 'full size, then resized');
});

test('controls fit and keep their full labels at every layout width', async (t) => {
  const p = await start(t);
  for (const hash of ['word', 'torus', 'drift']) {
    await p.goto(`${url}#${hash}`);
    for (const width of [320, 375, 421, 700, 851, 900, 1099, 1100, 1240, 1399, 1400, 1440]) {
      await p.setViewportSize({ width, height: 900 });
      const cut = await p.evaluate(() => {
        const range = document.createRange();
        const wraps = (el) => {
          range.selectNodeContents(el);
          const ends = [...range.getClientRects()].filter((r) => r.width).map((r) => r.bottom);
          return Math.max(...ends) - Math.min(...ends) > 12;
        };
        return [
          ...(document.documentElement.scrollWidth > innerWidth ? ['page'] : []),
          ...[...document.querySelectorAll('main .face-name, header button, #panel button')]
            .filter((el) => el.checkVisibility() && el.textContent.trim())
            // The small text buttons extend their hit area past the label on purpose.
            .filter(
              (el) =>
                (el.scrollWidth > el.clientWidth + 1 && !el.closest('.type-actions')) ||
                (el.localName === 'button' && wraps(el)),
            )
            .map((el) => el.textContent.trim()),
        ];
      });
      assert.deepEqual(cut, [], `${hash} at ${width}`);
    }
  }
});

test('preset stills select an animation by pointer, keyboard or URL without moving the page', async (t) => {
  const p = await start(t);
  await p.click('#tab-ring');
  const tiles = p.getByRole('radio');
  assert.equal(await tiles.count(), Object.keys(presets).length);
  assert.equal(await p.locator('#presets svg').count(), Object.keys(presets).length);
  assert(await p.getByRole('radio', { name: presets.torus }).isChecked());
  await p.getByRole('radio', { name: presets.torus }).press('ArrowRight');
  await p.waitForURL((u) => u.hash === '#waves');
  assert.equal(await p.evaluate(() => document.activeElement.value), 'waves');
  await p.goto(`${url}#plasma`);
  const plasma = p.getByRole('radio', { name: presets.plasma });
  assert(await plasma.isChecked());
  const box = await plasma.boundingBox();
  assert(box.x >= 0 && box.x + box.width <= 320);
  assert.equal(await p.evaluate(() => window.scrollY), 0);
  await p.setViewportSize({ width: 1440, height: 900 });
  await p.setViewportSize({ width: 375, height: 750 });
  await p.waitForFunction(() => {
    const tile = document.querySelector('#presets label:has(:checked)').getBoundingClientRect();
    return tile.left >= 0 && tile.right <= innerWidth;
  });
  await p.goBack();
  assert(await p.getByRole('radio', { name: presets.waves }).isChecked());
});

test('a shared mobile URL opens the requested design without hiding the theme switch', async (t) => {
  const p = await start(t);
  for (const hash of ['word', 'drift', 'media', 'globe']) {
    await p.goto(`${url}#${hash}`);
    await p.waitForSelector(hash === 'word' ? '#picture svg' : '#picture pre');
    assert.equal(await p.evaluate(() => window.scrollY), 0, hash);
    assert((await p.locator('#theme').boundingBox()).y >= 0);
  }
});

test('Pica fits above the proof and can be hidden across reloads without moving it', async (t) => {
  const p = await start(t);
  const cat = p.getByRole('button', { name: /Say hello to Pica/ });
  for (const [width, height] of [
    [320, 640],
    [390, 844],
    [851, 500],
    [1280, 720],
    [1440, 900],
  ]) {
    await p.setViewportSize({ width, height });
    for (const tab of ['word', 'ring', 'media']) {
      await p.click('#tab-' + tab);
      const pet = await cat.boundingBox();
      const head = await p.locator('header').boundingBox();
      const sheet = await p.locator('#canvas').boundingBox();
      assert(pet.width >= 44 && pet.height >= 44);
      assert(
        pet.y >= head.y + head.height && pet.y + pet.height <= sheet.y + 0.1,
        `${tab} at ${width}`,
      );
      assert(pet.x >= sheet.x && pet.x + pet.width <= sheet.x + sheet.width);
    }
  }
  await p.click('#tab-word');
  const before = await p.locator('#canvas').boundingBox();
  await p.click('#pica-toggle');
  assert(await cat.isHidden());
  assert.deepEqual(await p.locator('#canvas').boundingBox(), before);
  await p.reload();
  assert(await cat.isHidden());
  await p.getByRole('button', { name: 'Show Pica' }).click();
  assert(await cat.isVisible());
});

test('Pica stays still with reduced motion, prints on success, and ignores failed copies', async (t) => {
  const p = await start(t);
  await p.clock.install();
  const cat = p.locator('#pica');
  const ready = await cat.textContent();
  await p.fill('#name', 'Press');
  await p.clock.runFor(400);
  assert.equal(await cat.textContent(), ready);
  await p.evaluate(() =>
    Object.defineProperty(navigator, 'clipboard', {
      value: {
        writeText: async () => {
          throw Error('denied');
        },
      },
    }),
  );
  await p.click('#copy');
  await p.locator('#selection').waitFor();
  assert.equal(await cat.textContent(), ready);
  await p.evaluate(() => {
    navigator.clipboard.writeText = async () => {};
  });
  await p.click('#copy');
  const printed = await cat.textContent();
  assert.match(printed, /\|\|/);
  await p.clock.runFor(500);
  assert.equal(await cat.textContent(), printed);
  await p.clock.runFor(1000);
  assert.equal(await cat.textContent(), ready);
  await cat.press('Enter');
  assert.equal(await cat.textContent(), printed);
  assert.equal(
    (await getFile(p, '#action')).toString(),
    toSvg({ text: 'Press', color: '#db3a24' }),
  );
});

test('typing triggers a short reaction, then the heart receipt takes priority and stops', async (t) => {
  const p = await start(t);
  // Let the preference change reset the sprite before starting the test clock.
  // Otherwise that reset can race the first typing timer on a slow runner.
  await p.evaluate(() => {
    const motion = matchMedia('(prefers-reduced-motion: reduce)');
    motion.addEventListener('change', () => (window.motionChanged = true), { once: true });
    window.motionQuery = motion;
  });
  await p.emulateMedia({ reducedMotion: 'no-preference' });
  await p.waitForFunction(() => window.motionChanged);
  await p.clock.install({ time: new Date('2026-01-01T00:00:00Z') });
  await p.clock.pauseAt(new Date('2026-01-01T00:01:00Z'));
  const cat = p.locator('#pica');
  const ready = await cat.textContent();
  await p.fill('#name', 'Shop');
  await p.clock.runFor(250);
  assert.notEqual(await cat.textContent(), ready);
  await cat.click();
  await p.clock.runFor(950);
  assert.match(await cat.textContent(), /\|\|/);
  await p.fill('#name', 'Shop cat');
  await p.clock.runFor(300);
  assert.match(await cat.textContent(), /\|\|/);
  await p.clock.runFor(1700);
  assert.equal(await cat.textContent(), ready);
  await p.clock.fastForward(30000);
  assert.equal(await cat.textContent(), ready);
});

test('type case: all 64 font imports cover printable ASCII and match their catalog specimens', async () => {
  assert.deepEqual(fontIds.slice(0, 3), fonts);
  assert.equal(fontIds.length, 64);
  const phrases = new Set();
  for (const id of fontIds) {
    const { default: face } = await import(`asciility/fonts/${id}`);
    assert.equal(face, typefaces[id]);
    assert.equal(face.id, id);
    assert.equal(face.glyphs.length, 95);
    for (let c = 33; c <= 126; c++) {
      const glyph = renderText(String.fromCharCode(c), face);
      assert(glyph.trim(), `${id}: ${c}`);
      assert.match(glyph, /^[ -~\n]+$/);
    }
    const text = 'Asciility';
    phrases.add(renderText(text, face));
    const svg = toSvg({ text, font: face });
    const html = renderToStaticMarkup(h(AsciiText, { text, font: face }));
    assert.equal(html.match(/viewBox="[^"]+"/)[0], svg.match(/viewBox="[^"]+"/)[0]);
    if (fonts.includes(id)) assert.equal(svg, toSvg({ text, font: id }));
  }
  assert.equal(phrases.size, fontIds.length);
  assert.equal(cli('fonts').trim().split('\n').length, fontIds.length);
  assert.equal(
    cli('text', 'Pica', '--font', '3d-diagonal').trim(),
    toSvg({ text: 'Pica', font: typefaces['3d-diagonal'] }),
  );
  assert.throws(() => cli('text', 'test', '--font', 'constructor'), /Unknown font/);
});

test('type case: keyboard search, styles, clear, choose and cancel keep the correct proof', async (t) => {
  const p = await start(t);
  await p.fill('#name', 'Hello');
  await p.click('#browse');
  assert.equal(await p.locator('#specimens button:visible').count(), fontIds.length);
  assert.equal(await p.textContent('#sample-note'), 'Proof: Hello');
  await p.selectOption('#font-style', 'Framed');
  assert.equal(await p.locator('#specimens button:visible').count(), 8);
  await p.fill('#font-search', 'slant');
  assert(await p.isVisible('#reset-types'));
  await p.click('#reset-types');
  await p.fill('#font-search', '3d diag');
  await p.press('#font-search', 'ArrowDown');
  assert.equal(await p.evaluate(() => document.activeElement.dataset.id), '3d-diagonal');
  await p.keyboard.press('Enter');
  await p.waitForSelector('#typecase', { state: 'hidden' });
  const proof = async () => p.locator('#picture text').allTextContents();
  const rows = renderText('Hello', typefaces['3d-diagonal']).split('\n').filter(Boolean);
  assert.deepEqual(await proof(), rows);
  assert.equal(await p.locator('#quick-fonts input').count(), 3);
  await p.click('#code');
  await p.click('#browse');
  await p.keyboard.press('Escape');
  await p.waitForSelector('#typecase', { state: 'hidden' });
  assert.deepEqual(await proof(), rows);
  assert(await p.isVisible('#prompt'));
  await p.waitForFunction(() => document.activeElement.id === 'browse');
  await p.fill('#name', '');
  await p.click('#browse');
  await p.click('[data-id=cards]');
  assert(await p.isDisabled('#action'));
  await p.fill('#name', 'New');
  await p.click('#browse');
  assert.equal(await p.textContent('#sample-note'), 'Proof: New');
  assert(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
});

test('extra face travels with SVG, agent prompt, ZIP and runnable snippets without bundling the catalog', async (t) => {
  const p = await start(t);
  await p.goto(`${url}#fonts`);
  await p.click('[data-id=slant]');
  await p.fill('#name', 'A & B');
  const svg = toSvg({ text: 'A & B', font: typefaces.slant, color: '#db3a24' });
  assert.equal((await getFile(p, '#action')).toString(), svg);
  await p.click('#agent');
  assert((await p.inputValue('#task')).includes(svg));
  await p.click('#code');
  for (const react of [true, false]) {
    await p.click(react ? '#react' : '#vanilla');
    const code = await p.inputValue('#task');
    assert(code.includes("from 'asciility/fonts/slant'"));
    assert(code.length < 500);
    await runCode(p, code, react);
    const files = unzipSync(await getFile(p, '#zip'));
    assert.equal(strFromU8(files['a-b.svg']), svg);
    assert.equal(strFromU8(files[react ? 'Wordmark.tsx' : 'artwork.js']), code);
    const result = await build({
      bundle: true,
      write: false,
      metafile: true,
      external: ['react', 'react/*'],
      jsx: 'automatic',
      stdin: { contents: code, loader: 'tsx', resolveDir: process.cwd() },
    });
    const inputs = Object.keys(result.metafile.inputs);
    assert(inputs.some((f) => f.endsWith('/fonts/slant.js')));
    assert(!inputs.some((f) => f.endsWith('/typefaces.js') || f.endsWith('/fonts/cards.js')));
  }
});

test('imported fonts are selectable, searchable, removable and temporary', async (t) => {
  const p = await start(t);
  const file = 'docs/pica-press.flf';
  await p.click('#browse');
  const picker = p.waitForEvent('filechooser');
  await p.click('#browse-import');
  await (await picker).setFiles([file, 'node_modules/figlet/fonts/ANSI Shadow.flf']);
  await p.waitForSelector('#font-local');
  assert.equal(await p.textContent('#browse-label'), 'Browse 66');
  const before = await p.textContent('#picture');
  await p.click('#browse');
  await p.selectOption('#font-style', 'Imported');
  assert.equal(await p.locator('#specimens button:visible').count(), 2);
  await p.fill('#font-search', 'ansi');
  await p.press('#font-search', 'Enter');
  assert.match(await p.textContent('#picture'), /█/);
  await p.click('#tab-ring');
  await p.click('#tab-word');
  assert.match(await p.textContent('#picture'), /█/);
  await p.click('#remove-font');
  assert.equal(await p.textContent('#picture'), before);
  await p.click('#remove-font');
  assert(await p.isHidden('#font-local'));
  await p.setInputFiles('#font-file', file);
  await p.waitForSelector('#font-local');
  await p.reload();
  assert(await p.isHidden('#font-local'));
  assert.equal(await p.textContent('#browse-label'), 'Browse 64');
});

test('a malformed batch keeps the last proof, and identical filenames cannot replace a bundled font', async (t) => {
  const p = await start(t);
  const original = await getFile(p, '#action');
  const good = {
    name: 'Slant.flf',
    mimeType: 'text/plain',
    buffer: readFileSync('docs/pica-press.flf'),
  };
  await p.setInputFiles('#font-file', [
    good,
    { ...good, name: 'broken.flf', buffer: Buffer.from('bad') },
  ]);
  await p.waitForSelector('#font-notice');
  assert.match(await p.textContent('#font-notice'), /broken.flf.*header/);
  assert.deepEqual(await getFile(p, '#action'), original);
  assert.equal(await p.textContent('#browse-label'), 'Browse 64');
  await p.setInputFiles('#font-file', [good, good]);
  await p.waitForSelector('#font-local');
  await p.click('#browse');
  await p.fill('#font-search', 'slant');
  assert.equal(await p.locator('#specimens button:visible[data-id^="local-"]').count(), 2);
  assert(await p.isVisible('[data-id=slant]'));
  await p.setInputFiles('#font-file', { ...good, name: 'bad.ttf' });
  await p.waitForSelector('#type-notice');
  assert.match(await p.textContent('#type-notice'), /\.flf/);
  await p.setInputFiles('#font-file', { ...good, buffer: Buffer.alloc(2 * 1024 * 1024 + 1) });
  await p.waitForFunction(() =>
    document.querySelector('#type-notice').textContent.includes('2 MiB'),
  );
  assert.equal(await p.textContent('#browse-label'), 'Browse 66');
});

test('drop a local file and carry only the drawing into code, SVG, handoff and ZIP', async (t) => {
  const p = await start(t);
  const source = readFileSync('docs/pica-press.flf', 'utf8').replace(
    'Five-column letterforms',
    'PRIVATE FONT COMMENT',
  );
  const { parseFiglet } = await import('asciility/figlet');
  const text = 'A & B';
  await p.fill('#name', text);
  const expected = toSvg({ text, font: parseFiglet(source), color: '#db3a24' });
  await p.evaluate((source) => {
    const dataTransfer = new DataTransfer();
    dataTransfer.items.add(new File([source], 'Private.FLF', { type: 'text/plain' }));
    for (const type of ['dragover', 'drop'])
      document
        .querySelector('#canvas')
        .dispatchEvent(new DragEvent(type, { dataTransfer, bubbles: true, cancelable: true }));
  }, source);
  await p.waitForSelector('#font-local');
  assert(await p.isHidden('#font-drop'));
  assert.equal((await getFile(p, '#action')).toString(), expected);
  await p.click('#agent');
  const agent = await p.inputValue('#task');
  assert(agent.includes(expected));
  await p.click('#code');
  for (const react of [true, false]) {
    await p.click(react ? '#react' : '#vanilla');
    const snippet = await p.inputValue('#task');
    assert.match(snippet, /art/);
    assert.doesNotMatch(snippet, /asciility\/fonts/);
    await runCode(p, snippet, react);
    const files = unzipSync(await getFile(p, '#zip'));
    assert.equal(strFromU8(files['a-b.svg']), expected);
    assert.equal(strFromU8(files[react ? 'Wordmark.tsx' : 'artwork.js']), snippet);
    assert.equal(strFromU8(files['AGENT.txt']), agent);
    assert.doesNotMatch(
      JSON.stringify(Object.entries(files).map(([k, f]) => [k, strFromU8(f)])),
      /Private\.FLF|PRIVATE FONT COMMENT|flf2a|glyphs/,
    );
  }
});

test('wordmark limits keep the full entry and explain invalid text at the field', async (t) => {
  const p = await start(t);
  await p.setViewportSize({ width: 375, height: 667 });
  const text = '1234567890'.repeat(4);
  const input = p.locator('#name');
  await input.fill(text.slice(0, 35));
  for (const n of [35, 36, 37]) {
    if (n > 35) await input.press(text[n - 1]);
    assert.equal(await input.inputValue(), text.slice(0, n));
    assert.equal(await p.textContent('#count'), `${n} / 36`);
    assert.equal(await p.isDisabled('#action'), n > 36);
  }
  // Insert the whole value in one operation as when pasting, not just keystrokes.
  for (const n of [35, 36, 37, 40]) {
    await input.selectText();
    await p.keyboard.insertText(text.slice(0, n));
    assert.equal(await input.inputValue(), text.slice(0, n));
    assert.equal(await p.isDisabled('#action'), n > 36);
  }
  for (const [value, reason] of [
    [text, /Remove 4/],
    ['Zoë', /ASCII/],
    ['', /Enter a name/],
  ]) {
    await input.fill(value);
    assert.equal(await input.inputValue(), value);
    assert.equal(await input.getAttribute('aria-invalid'), 'true');
    assert.match(await input.getAttribute('aria-describedby'), /text-error/);
    assert.match(await p.textContent('#text-error'), reason);
    const field = await input.boundingBox(),
      error = await p.locator('#text-error').boundingBox();
    assert(error.y >= field.y + field.height && error.y + error.height < 667);
    for (const id of ['action', 'copy', 'code', 'agent', 'zip'])
      assert(await p.isDisabled('#' + id));
    // Keep the last valid lettering for reference only. Nothing can export it.
    assert.equal(await p.locator('#picture svg').count(), value ? 1 : 0);
    assert.equal(await p.locator('#picture svg:not(.stale)').count(), 0);
  }
  await p.click('#browse');
  assert.equal(await p.textContent('#sample-note'), 'Sample: Asciility');
  await p.keyboard.press('Escape');
  await input.fill(text.slice(0, 36));
  assert.equal(await input.getAttribute('aria-invalid'), 'false');
  assert.equal(await p.textContent('#text-error'), '');
  assert.equal(
    (await getFile(p, '#action')).toString(),
    toSvg({ text: text.slice(0, 36), color: '#db3a24' }),
  );
});

test('full-size lettering pans within the sheet and returns to the fitted view', async (t) => {
  const p = await start(t);
  await p.fill('#name', '1234567890'.repeat(3) + '123456');
  const proof = p.locator('#picture'),
    zoom = p.locator('#zoom');
  await zoom.click();
  assert.equal(await zoom.innerText(), 'Fit');
  assert(await p.isHidden('#ruler'));
  assert(
    await proof.evaluate((el) => {
      el.scrollLeft = el.scrollWidth;
      return (
        el.scrollLeft > 0 &&
        el.querySelector('svg').getBoundingClientRect().width === 352 * 6 &&
        el === document.activeElement &&
        document.documentElement.scrollWidth <= innerWidth
      );
    }),
  );
  await p.keyboard.press('Escape');
  assert(await zoom.evaluate((el) => el === document.activeElement));
  assert(await proof.evaluate((el) => el.scrollWidth === el.clientWidth && !el.scrollLeft));
  assert(await p.isVisible('#ruler'));
  await zoom.click();
  await p.click('#tab-ring');
  assert(await zoom.isHidden());
  assert.equal(await proof.getAttribute('role'), null);
});

test('pending conversion locks all clip outputs and failed replacements preserve the named source', async (t) => {
  const p = await start(t);
  await p.click('#tab-media');
  await p.click('#code');
  // Hold the actual file read so even a four-frame GIF has a deterministic pending state.
  await p.evaluate(() => {
    const read = File.prototype.arrayBuffer;
    const gate = new Promise((resolve) => (window.resumeRead = resolve));
    File.prototype.arrayBuffer = async function () {
      await gate;
      return read.call(this);
    };
  });
  const downloads = [];
  p.on('download', (d) => downloads.push(d.suggestedFilename()));
  await p.setInputFiles('#file', 'tests/alpha.gif');
  assert.match(await p.textContent('#progress'), /alpha.gif/);
  for (const id of [
    'action',
    'downloadjson',
    'code',
    'copy',
    'agent',
    'preview',
    'copyagent',
    'zip',
    'import',
  ]) {
    assert(await p.isDisabled('#' + id), id);
    await p.locator('#' + id).evaluate((b) => b.click());
  }
  assert(await p.isHidden('#prompt'));
  assert.equal(await p.inputValue('#task'), '');
  await p.getByRole('button', { name: 'Cobalt' }).click();
  await p.click('#tab-word');
  assert(await p.isEnabled('#action'));
  await p.click('#tab-media');
  assert(await p.isDisabled('#downloadjson'));
  await p.evaluate(() => window.resumeRead());
  await p.waitForURL((u) => u.hash === '#custom');
  const first = await getFile(p, '#downloadjson');
  assert.deepEqual(downloads, ['custom.json']);
  assert.equal(JSON.parse(first).frames.length, 4);
  assert.equal(await p.textContent('#clipname'), 'Selected: alpha.gif');
  assert(await p.isVisible('#lifetime'));
  await p.setInputFiles('#file', {
    name: 'broken.gif',
    mimeType: 'image/gif',
    buffer: Buffer.from('oops'),
  });
  await p.waitForSelector('#import:enabled');
  assert.match(await p.textContent('#progress'), /broken.gif.*alpha.gif.*still selected.*Try/);
  assert.deepEqual(await getFile(p, '#downloadjson'), first);
  await p.click('#clip-drift');
  assert(await p.isHidden('#progress'));
  await p.click('#clip-custom');
  assert.equal(await p.textContent('#clipname'), 'Selected: alpha.gif');
  assert(await p.isHidden('#progress'));
});

test('a missing local clip offers recovery without exporting the sample by mistake', async (t) => {
  const p = await start(t);
  await p.goto(url + '#custom');
  await p.reload();
  assert(await p.isVisible('#missing-clip'));
  assert.equal(await p.locator('#picture pre').count(), 0);
  for (const id of ['action', 'downloadjson', 'copy', 'code', 'zip', 'agent'])
    assert(await p.isDisabled('#' + id));
  await p.click('#clip-drift');
  assert.equal(await p.textContent('#info'), '72 frames');
  assert(await p.isEnabled('#action'));
  await p.goBack();
  const chooser = p.waitForEvent('filechooser');
  await p.click('#restore-clip');
  await (await chooser).setFiles('tests/alpha.gif');
  await p.waitForSelector('#clip-custom');
  assert(await p.isHidden('#missing-clip'));
  assert.equal(await p.textContent('#info'), '4 frames');
  assert(await p.isEnabled('#downloadjson'));
});

test('ink preserves the paused grid and preview matches the standalone HTML on both stocks', async (t) => {
  const p = await start(t);
  await p.click('#theme');
  await p.click('#tab-media');
  const pre = p.locator('#picture pre');
  const startFrame = await pre.textContent();
  await p.click('#toggle');
  await p.waitForFunction(
    (frame) => document.querySelector('#picture pre').textContent !== frame,
    startFrame,
  );
  await p.click('#toggle');
  const paused = await pre.textContent();
  assert.notEqual(paused, startFrame);
  const saved = await p.context().newPage();
  for (const [ink, color, stock, bg] of [
    ['Cobalt', 'rgb(23, 72, 177)', 'white', 'rgb(255, 255, 255)'],
    ['White', 'rgb(255, 255, 255)', 'black', 'rgb(0, 0, 0)'],
    ['Vermilion', 'rgb(219, 58, 36)', 'white', 'rgb(255, 255, 255)'],
  ]) {
    await p.getByRole('button', { name: ink, exact: true }).click();
    assert.equal(await pre.evaluate((el) => getComputedStyle(el).color), color);
    assert.equal(await p.textContent('#advice'), `HTML: ${stock}`);
    await saved.setContent((await getFile(p, '#action')).toString());
    await p.click('#preview');
    for (const el of [saved.locator('main > div > div'), p.locator('#output-stage > div')]) {
      assert.equal(await el.evaluate((node) => getComputedStyle(node).backgroundColor), bg);
      assert.equal(await el.locator('pre').textContent(), startFrame);
    }
    await p.keyboard.press('Escape');
    await p.waitForSelector('#output-stage pre', { state: 'detached' });
    assert.equal(await pre.textContent(), paused);
    assert.equal(await p.textContent('#playLabel'), 'Play');
  }
});

test('font search preserves non-Latin letters, accents and punctuation-only queries', async (t) => {
  const p = await start(t);
  const buffer = readFileSync('docs/pica-press.flf');
  await p.setInputFiles(
    '#font-file',
    ['東京', 'Café', '!!!'].map((name) => ({
      name: name + '.flf',
      mimeType: 'text/plain',
      buffer,
    })),
  );
  await p.waitForSelector('#font-local');
  await p.click('#browse');
  for (const [query, count] of [
    ['東京', 1],
    ['東京駅', 0],
    ['CAFE\u0301', 1],
    ['!!!', 1],
    ['???', 0],
    ['Big Money', 1],
    ['', 67],
  ]) {
    await p.fill('#font-search', query);
    assert.equal(await p.locator('#specimens button:visible').count(), count, query);
  }
});

test('an import that fails in another tab is reported on return, then cleared', async (t) => {
  const p = await start(t);
  await p.click('#tab-media');
  await p.evaluate(() => {
    const gate = new Promise((resolve) => (window.resumeRead = resolve));
    const read = File.prototype.arrayBuffer;
    File.prototype.arrayBuffer = async function () {
      await gate;
      return read.call(this);
    };
  });
  await p.setInputFiles('#file', {
    name: 'broken.gif',
    mimeType: 'image/gif',
    buffer: Buffer.from('oops'),
  });
  await p.click('#tab-word');
  await p.evaluate(() => window.resumeRead());
  await p.waitForTimeout(200);
  await p.click('#tab-media');
  assert(await p.isVisible('#progress'));
  assert.match(await p.textContent('#progress'), /broken\.gif.*Drift is still selected/);
  assert(await p.isEnabled('#action'));
  await p.click('#tab-word');
  await p.click('#tab-media');
  assert(await p.isHidden('#progress'));
});

test('animations use the paper of a short laptop screen without hiding the ink', async (t) => {
  const p = await start(t);
  await p.setViewportSize({ width: 1280, height: 720 });
  await p.click('#tab-ring');
  const art = await p.locator('#picture pre').boundingBox();
  assert(art.height >= 200, `${art.height}px`);
  const inks = await p.locator('#inks').boundingBox();
  assert(inks.y + inks.height <= 720, `${inks.y + inks.height}px`);
});

test('a phone keeps the live artwork in view beside the settings, then lets it go', async (t) => {
  const p = await start(t);
  await p.setViewportSize({ width: 390, height: 844 });
  await p.click('#tab-ring');
  const pinned = () => p.locator('#canvas').evaluate((el) => el.classList.contains('pinned'));
  assert.equal(await pinned(), false);
  const stage = await p.locator('#picture pre').elementHandle();
  const height = await p.evaluate(() => document.documentElement.scrollHeight);
  await p.evaluate(() => scrollTo(0, document.documentElement.scrollHeight));
  await p.waitForFunction(() => document.querySelector('#canvas.pinned'));
  assert.equal(await p.evaluate(() => document.documentElement.scrollHeight), height);
  const box = await p.locator('#picture pre').boundingBox();
  assert(box.y >= 0 && box.y + box.height <= 132 && box.height > 80);
  await p.getByRole('button', { name: 'Cobalt' }).click();
  assert(await stage.evaluate((el) => el.isConnected));
  assert(await pinned());
  await p.click('#code');
  await p.evaluate(() => scrollTo(0, document.documentElement.scrollHeight));
  await p.waitForFunction(() => !document.querySelector('#canvas.pinned'));
  await p.evaluate(() => scrollTo(0, 0));
  assert.equal(await pinned(), false);
});

test('copy and download confirm on the button, then restore its label', async (t) => {
  const p = await start(t);
  await p.evaluate(() =>
    Object.defineProperty(navigator, 'clipboard', { value: { writeText: async () => {} } }),
  );
  const label = (id) => p.locator(id).innerText();
  await p.click('#copy');
  await p.waitForFunction(() => /Copied/.test(document.querySelector('#copy').textContent));
  await p.click('#copy');
  await getFile(p, '#action');
  assert.match(await label('#action'), /Saved/);
  await p.waitForFunction(() => /Copy HTML/.test(document.querySelector('#copy').textContent));
  await p.waitForFunction(() => /Download SVG/.test(document.querySelector('#action').textContent));
  // Changing the panel while it confirms must not bring back an old label.
  await p.click('#code');
  await p.click('#copyagent');
  await p.waitForFunction(() => /Copied/.test(document.querySelector('#copyagent').textContent));
  await p.click('#agent');
  assert.equal(await label('#copyagent'), 'Copy for agent');
  await p.waitForTimeout(1900);
  assert.equal(await label('#copyagent'), 'Copy for agent');
});

test('animation paper matches the exported background in dark mode', async (t) => {
  const p = await start(t);
  await p.click('#theme');
  await p.click('#tab-ring');
  const paper = () => p.locator('#canvas').evaluate((el) => getComputedStyle(el).backgroundColor);
  for (const [ink, color] of [
    ['Vermilion', 'rgb(255, 255, 255)'],
    ['White', 'rgb(0, 0, 0)'],
  ]) {
    await p.getByRole('button', { name: ink, exact: true }).click();
    assert.equal(await paper(), color);
    await p.click('#preview');
    const output = p.locator('#output-stage > div');
    assert.equal(await output.evaluate((el) => getComputedStyle(el).backgroundColor), color);
    await p.keyboard.press('Escape');
  }
});

test('an unsupported character is named with a plain alternative, without blaming the length', async (t) => {
  const p = await start(t);
  await p.fill('#name', 'Zo');
  const rows = await p.locator('#picture text').allTextContents();
  const over = () => p.locator('#count').evaluate((el) => el.classList.contains('over'));
  for (const [text, message] of [
    ['Zoë', 'ë isn’t available in ASCII. Try e'],
    ['Zoe\u0308', 'ë isn’t available in ASCII. Try e'],
    ['It’s', '’ isn’t available in ASCII. Try \''],
    ['東京', '東 isn’t available in ASCII. Use English letters, numbers or punctuation.'],
    ['Zo\u200b', 'Remove the invisible or special space to use ASCII.'],
  ]) {
    await p.fill('#name', text);
    assert.equal(await p.textContent('#text-error'), message);
    assert.equal(await over(), false);
    assert.deepEqual(await p.locator('#picture .stale text').allTextContents(), rows);
    assert.equal(await p.locator('#picture svg').getAttribute('aria-hidden'), 'true');
    assert.equal(await p.textContent('#info'), 'Still showing Zo');
    for (const id of ['action', 'copy', 'code', 'agent']) assert(await p.isDisabled('#' + id));
  }
  await p.fill('#name', 'A'.repeat(37));
  assert.equal(await over(), true);
  await p.fill('#name', 'Zoe');
  assert.equal(await over(), false);
  assert.equal(await p.locator('#picture .stale').count(), 0);
  assert(await p.isEnabled('#action'));
});

test('shared links open without focusing or scrolling to a control', async (t) => {
  const p = await start(t);
  for (const hash of ['word', 'media', 'drift', 'custom', 'torus']) {
    await p.goto('about:blank');
    await p.goto(`${url}#${hash}`);
    assert.equal(await p.evaluate(() => document.activeElement.localName), 'body', hash);
    assert.equal(await p.evaluate(() => document.getElementById(location.hash.slice(1))), null);
    assert.equal(await p.evaluate(() => scrollY), 0);
  }
});

test('the code panel fits its content and keeps each copy button beside its text', async (t) => {
  const p = await start(t);
  for (const width of [320, 1280]) {
    await p.setViewportSize({ width, height: 800 });
    for (const tab of ['word', 'ring']) {
      await p.click('#tab-' + tab);
      if (await p.isHidden('#prompt')) await p.click('#code');
      const layout = await p.evaluate(() => {
        const box = (id) => document.getElementById(id).getBoundingClientRect();
        const task = document.getElementById('task');
        return {
          gap: box('task').top - box('copyagent').bottom,
          below: box('copyagent').top >= box('setup').bottom,
          spare: task.clientHeight - task.scrollHeight,
          fits: task.scrollHeight <= task.clientHeight + 1,
          page: document.documentElement.scrollWidth <= innerWidth,
        };
      });
      assert(layout.gap >= 0 && layout.gap < 40, JSON.stringify(layout));
      assert(layout.below && layout.fits && layout.spare <= 1 && layout.page, JSON.stringify(layout));
    }
  }
  await p.click('#agent');
  assert(await p.locator('#task').evaluate((el) => el.clientHeight <= 460));
});
