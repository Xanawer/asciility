import { before, after, test } from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { chromium } from 'playwright';
import React from 'react';
import { renderToString } from 'react-dom/server';
import { Ascii } from 'asciility/react';
import { AsciiText } from 'asciility/text';

let browser, script;
const clip = {
  width: 4,
  height: 1,
  posterFrame: 1,
  frames: [{ text: 'ZERO', durationMs: 100 }, { text: 'ONE', durationMs: 150 }, 'TWO'],
};
before(async () => {
  browser = await chromium.launch();
  const result = await build({
    bundle: true,
    write: false,
    stdin: {
      resolveDir: process.cwd(),
      contents: `
    import {createAscii} from 'asciility';
    import 'asciility/element';
    import {Ascii,AsciiText} from 'asciility/react';
    import {convertMedia} from 'asciility/convert';
    import {createElement as h, StrictMode} from 'react';
    import {hydrateRoot} from 'react-dom/client';
    const hydrateComponent = (Component) => (props) => hydrateRoot(document.querySelector('#host'), h(StrictMode, null, h(Component, props)));
    Object.assign(window,{createAscii,convertMedia,hydrate:hydrateComponent(Ascii),hydrateText:hydrateComponent(AsciiText)})`,
    },
  });
  script = result.outputFiles[0].text;
});
after(async () => await browser?.close());
async function pageFor(t, content = '', reducedMotion = 'no-preference') {
  const p = await browser.newPage({ reducedMotion });
  p.setDefaultTimeout(4000);
  const errors = [],
    requests = [];
  p.on('pageerror', (e) => errors.push(e.message));
  p.on('console', (m) => {
    if (m.type() === 'error' && !m.text().startsWith('Failed to load resource'))
      errors.push(m.text().slice(0, 240));
  });
  t.after(async () => {
    await p.close();
    assert.deepEqual(errors, []);
  });
  await p.route('**/*', (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === '/')
      return route.fulfill({
        contentType: 'text/html',
        body: `<!doctype html><body><div id="host" style="width:300px">${content}</div>`,
      });
    requests.push(path);
    return path === '/clip.json'
      ? route.fulfill({ json: clip })
      : route.fulfill({ status: 404, body: 'missing' });
  });
  await p.goto('https://ascii.test');
  await p.addScriptTag({ content: script });
  return { p, requests };
}

test('plain JS: motion-safe lazy poster, seek, loop and teardown preserve siblings', async (t) => {
  const { p, requests } = await pageFor(t, '<i>sibling</i>', 'reduce');
  await p.evaluate(() => {
    window.player = createAscii('#host', {
      src: '/clip.json',
      poster: { width: 4, height: 1, text: 'ONE' },
    });
  });
  await p.waitForTimeout(120);
  assert.deepEqual(requests, []);
  assert.equal(await p.textContent('pre'), 'ONE');
  await p.emulateMedia({ reducedMotion: 'no-preference' });
  await p.waitForFunction(() => document.querySelector('pre').textContent === 'ZERO');
  assert.deepEqual(requests, ['/clip.json']);
  await p.evaluate(() => {
    player.pause();
    player.seek(350 + 250);
  });
  await p.waitForTimeout(200);
  assert.equal(await p.textContent('pre'), 'TWO');
  await p.evaluate(() => player.seek(100));
  assert.equal(await p.textContent('pre'), 'ONE');
  await p.evaluate(() => {
    player.destroy();
    player.destroy();
  });
  assert.equal(await p.textContent('#host'), 'sibling');
});
test('offscreen hosts defer fetching and a failed URL keeps its fallback', async (t) => {
  const { p, requests } = await pageFor(t);
  await p.evaluate(() => {
    document.querySelector('#host').style.marginTop = '200vh';
    createAscii('#host', {
      src: '/missing',
      poster: { width: 4, height: 1, text: 'safe' },
      onError: (e) => (window.problem = e.message),
    });
  });
  await p.waitForTimeout(140);
  assert.deepEqual(requests, []);
  await p.locator('#host').scrollIntoViewIfNeeded();
  await p.waitForFunction(() => window.problem?.includes('404'));
  assert.equal(await p.textContent('pre'), 'safe');
});
test('finite playback holds its last frame and untrusted strings remain literal text', async (t) => {
  const { p } = await pageFor(t);
  await p.evaluate(() => {
    window.player = createAscii('#host', {
      src: ['<img src=x>', 'finished'],
      loop: false,
      autoplay: false,
    });
  });
  assert.equal(await p.locator('img').count(), 0);
  assert.equal(await p.textContent('pre'), '<img src=x>');
  await p.evaluate(() => player.play());
  await p.waitForTimeout(480);
  assert.equal(await p.textContent('pre'), 'finished');
  await p.evaluate(() => player.play());
  assert.equal(await p.textContent('pre'), '<img src=x>');
});
test('HTML element works without a fixed host height and disconnects cleanly', async (t) => {
  const { p } = await pageFor(
    t,
    '<ascii-player src="/clip.json" label="Drift" loop></ascii-player>',
  );
  const art = p.locator('ascii-player pre');
  await art.waitFor();
  assert.equal(await art.textContent(), 'ONE');
  assert.ok((await art.boundingBox()).height > 10);
  await p.evaluate(() => document.querySelector('ascii-player').seek(250));
  assert.equal(await art.textContent(), 'TWO');
  assert.equal(
    await p.evaluate(() => {
      const el = document.querySelector('ascii-player');
      el.remove();
      return el.shadowRoot.querySelectorAll('pre').length;
    }),
    0,
  );
});
test('SSR and React StrictMode hydration retain the poster, then play on preference change', async (t) => {
  const props = {
    src: '/clip.json',
    poster: { text: 'ONE', width: 4, height: 1 },
    label: 'A test',
  };
  const markup = renderToString(React.createElement(Ascii, props));
  assert.match(markup, />ONE<\/pre>/);
  const { p, requests } = await pageFor(t, markup, 'reduce');
  await p.evaluate((props) => {
    window.root = hydrate(props);
  }, props);
  await p.waitForTimeout(150);
  assert.deepEqual(requests, []);
  await p.emulateMedia({ reducedMotion: 'no-preference' });
  await p.waitForFunction(() => document.querySelector('pre').textContent === 'TWO');
  await p.evaluate(() => root.unmount());
  assert.equal(await p.locator('pre').count(), 0);
  assert.deepEqual(requests, ['/clip.json']);
});
test('GIF conversion preserves transparent margins and timestamps', async (t) => {
  const { p } = await pageFor(t, '<input type="file">');
  await p.locator('input').setInputFiles('tests/alpha.gif');
  const result = await p.evaluate(() => convertMedia(document.querySelector('input').files[0]));
  assert.equal(result.frames.length, 4);
  assert.equal(result.frames[0].durationMs, 250);
  assert.ok(result.frames[0].text.split('\n').findIndex((line) => line.trim()) > 20);
});

test('static text fits its column before hydration and keeps a fixed grid in styled headings', async (t) => {
  const props = { art: '  A   z  \r\n\r\nB     c----', label: 'A banner' };
  const markup = renderToString(React.createElement(AsciiText, props));
  const { p, requests } = await pageFor(t, markup);
  await p.addStyleTag({
    content: `#host {text-align:right;direction:rtl;text-transform:uppercase;
    font:italic 42px serif;letter-spacing:7px;word-spacing:20px;line-height:3}`,
  });
  const banner = p.getByRole('img', { name: props.label });
  const initial = await banner.boundingBox();
  assert.equal(initial.width, 300);
  assert.equal(initial.height, 150);
  await p.evaluate((props) => {
    window.root = hydrateText(props);
  }, props);
  await p.waitForTimeout(80);
  assert.deepEqual(await banner.boundingBox(), initial);
  for (const width of [123, 640]) {
    await p.locator('#host').evaluate((el, w) => {
      el.style.width = `${w}px`;
    }, width);
    const bounds = await banner.boundingBox();
    assert.equal(bounds.width, width);
    assert.equal(bounds.height, width / 2);
    const columns = await banner.locator('text').evaluateAll((rows) =>
      rows.map((row) => {
        const p = row.getStartPositionOfChar(6);
        return [Math.round(p.x), Number(p.y.toFixed(3)), row.getNumberOfChars()];
      }),
    );
    assert.deepEqual(columns, [
      [36, 8.5, 7],
      [36, 30.5, 11],
    ]);
  }
  assert.deepEqual(requests, []);
  await p.evaluate(() => root.unmount());
});

test('static art accepts unpadded rows, stays decorative by default and escapes markup', () => {
  const render = (art) => renderToString(React.createElement(AsciiText, { art }));
  assert.equal(render('  \n\t'), '');
  const rows = render([' a  ', '\t<svg>']);
  assert.equal(rows, render(' a\n    <svg>'));
  assert.match(rows, /viewBox="0 0 54 22"/);
  assert.match(rows, /aria-hidden="true"/);
  assert.match(rows, /&lt;svg&gt;/);
});
