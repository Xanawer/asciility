import { createAscii } from 'asciility';
import { torus } from 'asciility/presets';
import { repel } from 'asciility/effects';
import { convertMedia } from 'asciility/convert';
import drift from './drift.json';

const $ = (id) => document.getElementById(id);
const motion = matchMedia('(prefers-reduced-motion: reduce)');
const sources = { drift, torus: torus() };
let id = location.hash === '#torus' ? 'torus' : 'drift',
  react = true,
  player,
  playing = !motion.matches;
const copyIcon =
  '<svg viewBox="0 0 24 24"><rect x="8" y="8" width="13" height="13" rx="2"/><path d="M15 5V3H3v12h2"/></svg>';
const tell = (text) => {
  $('status').textContent = text;
  $('status').hidden = !text;
};
function snippet() {
  const procedural = id === 'torus',
    interactive = $('effect').checked;
  const imports = [
    react
      ? `'use client';\n\nimport { Ascii } from 'asciility/react';`
      : `import { createAscii } from 'asciility';`,
  ];
  const constants = [];
  if (procedural) {
    imports.push(`import { torus } from 'asciility/presets';`);
    constants.push('const source = torus();');
  }
  if (interactive) {
    imports.push(`import { repel } from 'asciility/effects';`);
    constants.push('const effect = repel();');
  }
  const src = procedural ? 'source' : `'/${id}.json'`;
  const body = react
    ? `export default function Hero() {\n  return (\n    <Ascii\n      src={${src}}${interactive ? '\n      effect={effect}' : ''}\n      color="#ddcfff"\n    />\n  );\n}`
    : `const player = createAscii('#hero', {\n  src: ${src},${interactive ? '\n  effect,' : ''}\n  color: '#ddcfff',\n});\n\n// On unmount: player.destroy();`;
  const code = [imports.join('\n'), constants.join('\n'), body].filter(Boolean).join('\n\n');
  const view = $('code');
  view.replaceChildren();
  for (const part of code.split(
    /('[^']*'|"[^"]*"|\b(?:export|default|import|from|const|return|function)\b)/g,
  )) {
    const span = document.createElement('span');
    span.textContent = part;
    span.className = /^['"]/.test(part) ? 'string' : /^[a-z]+$/.test(part) ? 'word' : '';
    view.append(span);
  }
  $('hint').textContent =
    (procedural
      ? 'The torus runs without a media file.'
      : `Download JSON and put ${id}.json in your public folder.`) +
    (react ? '' : ' Add a <div id="hero"></div> to your page.');
  $('react').setAttribute('aria-pressed', react);
  $('vanilla').setAttribute('aria-pressed', !react);
}
function control() {
  $('play').setAttribute('aria-label', playing ? 'Pause' : 'Play');
  $('play')
    .querySelector('path')
    .setAttribute('d', playing ? 'M4 3h4v14H4zM12 3h4v14h-4z' : 'M5 2v16l12-8z');
}
function preview() {
  const src = sources[id];
  player?.destroy();
  player = createAscii('#hero', {
    src,
    autoplay: playing,
    effect: $('effect').checked ? repel() : undefined,
    label:
      id === 'torus' ? 'Rotating torus' : id === 'drift' ? 'Drifting jellyfish' : 'Imported clip',
  });
  if (playing && motion.matches) player.play();
  for (const name of ['drift', 'torus', 'custom'])
    $(name).setAttribute('aria-pressed', id === name);
  $('save').hidden = id === 'torus';
  $('meta').textContent =
    `${src.width} × ${src.height} · ${src.frames ? src.frames.length + ' frames' : 'Generated'}`;
  $('instruction').textContent = $('effect').checked
    ? 'Move your pointer across the artwork.'
    : 'GIFs and videos are processed locally.';
  control();
  snippet();
}
for (const name of ['drift', 'torus', 'custom'])
  $(name).onclick = () => {
    id = name;
    preview();
  };
$('effect').onchange = preview;
$('react').onclick = () => {
  react = true;
  snippet();
};
$('vanilla').onclick = () => {
  react = false;
  snippet();
};
$('play').onclick = () => {
  playing = !playing;
  playing ? player.play() : player.pause();
  control();
};
motion.addEventListener('change', () => {
  playing = !motion.matches;
  preview();
});
$('import').onclick = () => $('file').click();
$('file').onchange = async () => {
  const file = $('file').files[0];
  if (!file) return;
  $('file').value = '';
  $('import').disabled = true;
  tell('Reading clip…');
  try {
    sources.custom = await convertMedia(file, {
      onProgress: (n, total) => tell(`Converting locally · ${n} / ${total}`),
    });
    id = 'custom';
    $('custom').hidden = false;
    tell('');
    preview();
  } catch (e) {
    tell(e.message);
  } finally {
    $('import').disabled = false;
  }
};
$('save').onclick = () => {
  const link = document.createElement('a');
  const url = URL.createObjectURL(
    new Blob([JSON.stringify(sources[id])], { type: 'application/json' }),
  );
  link.href = url;
  link.download = `${id}.json`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
};
for (const button of document.querySelectorAll('.copy')) {
  button.innerHTML = copyIcon;
  button.onclick = async () => {
    const element = $(button.dataset.copy);
    try {
      await navigator.clipboard.writeText(element.textContent);
      button.textContent = '✓';
      setTimeout(() => (button.innerHTML = copyIcon), 1400);
    } catch {
      const range = document.createRange();
      range.selectNodeContents(element);
      getSelection().removeAllRanges();
      getSelection().addRange(range);
      tell('Text selected. Use your usual copy shortcut.');
    }
  };
}
preview();
