import { createAscii } from 'asciility';
import { mountTypecase } from './typecase.js';
import { mountPica } from './pica.js';
import { proofStock, setGrid, previewHtml } from './proof.js';
import { presets } from 'asciility/presets';
import { mountPresets } from './presets.js';
import { sceneSource, sceneLabel } from 'asciility/embed';
import { repel } from 'asciility/effects';
import { clipSource } from './clip-source.js';
import { wordmark, documentHtml, htmlFragment } from '../dist/exports.js';
import { zipSync, strToU8 } from 'fflate';
import { handoff, install } from './handoff.js';

const $ = (id) => document.getElementById(id);
const colors = {
  Vermilion: '#db3a24',
  Black: '#20231f',
  Cobalt: '#1748b1',
  Pine: '#047959',
  Mulberry: '#85368e',
  White: '#ffffff',
};
const motion = matchMedia('(prefers-reduced-motion: reduce)');
const pica = mountPica($('pica'), $('pica-toggle'), motion);
const media = clipSource(updateMedia);
let ink = colors.Vermilion,
  paused = motion.matches,
  mode = 'word',
  player,
  design,
  open = '',
  react = true;
$('install').textContent = install;
const typecase = mountTypecase(() => {
  render();
  pica.edit();
});
$('picker').oninput = () => applyInk($('picker').value);
for (const [name, value] of Object.entries(colors)) {
  const b = document.createElement('button');
  b.setAttribute('aria-label', name);
  b.title = name;
  b.style.setProperty('--color', value);
  b.onclick = () => applyInk(value);
  $('inks').append(b);
}
const presetPicker = mountPresets($('presets'), (id) => navigate(id));
function tell(text, error = false) {
  const inPanel = !error && !$('prompt').hidden && $('prompt').contains(document.activeElement);
  $('status').textContent = inPanel ? '' : text;
  $('status').classList.toggle('bad', error);
  $('panelstatus').textContent = inPanel ? text : '';
}
function play() {
  if (!player) return;
  if (paused) player.pause();
  else player.play();
  $('playLabel').textContent = paused ? 'Play' : 'Pause';
  $('playIcon').setAttribute('d', paused ? 'M4 2v14l11-7z' : 'M4 2h3v14H4zm7 0h3v14h-3z');
}
function canExport() {
  return !!design && !(mode === 'media' && media.busy);
}
// Fit the box to its content. The stylesheet caps the height.
function fitCode() {
  const box = $('task');
  box.style.height = 'auto';
  box.style.height = `${box.scrollHeight + box.offsetHeight - box.clientHeight}px`;
}
window.addEventListener('resize', () => {
  if (!$('prompt').hidden) fitCode();
});
function panel() {
  const agent = open === 'agent';
  const ready = canExport();
  for (const k of ['agent', 'code'])
    $(k).setAttribute('aria-expanded', String(ready && open === k));
  $('prompt').hidden = !open || !ready;
  $('frame-data').open = false;
  $('frame-data').hidden = true;
  $('frame-json').value = '';
  if ($('prompt').hidden) {
    $('task').value = '';
    return;
  }
  const clip = design.options.clip;
  // Show the ZIP's small module. Only serialize the entire clip on copy or
  // when the reader explicitly expands the frame data.
  const example = handoff(design, react, agent || !!clip);
  $('targets').hidden = agent && !!design.svg;
  $('heading').textContent = agent ? 'Agent instructions' : 'Embed code';
  $('react').setAttribute('aria-pressed', String(react));
  $('vanilla').setAttribute('aria-pressed', String(!react));
  $('setup').hidden = agent;
  $('copyagent').textContent = agent ? 'Copy for agent' : 'Copy code';
  if (!agent && clip) {
    $('frame-data').hidden = false;
    $('frame-summary').textContent = `Frame data: ${example.asset} (${clip.frames.length} frames)`;
  }
  $('instructions').textContent = !agent
    ? (clip ? 'Preview shows the ZIP version. Copy code includes the frames inline. ' : '') +
      example.instructions
    : design.svg
      ? 'Tell your agent where to place the wordmark. The SVG is included.'
      : clip
        ? 'Attach the ZIP below with these instructions. Your agent needs the JSON file inside.'
        : 'Tell your agent where to place it. The instructions include setup, code and checks.';
  $('task').wrap = agent || clip ? 'soft' : 'off';
  $('task').value = agent ? example.agent : example.code;
  fitCode();
  $('task').scrollTop = 0;
  $('task').scrollLeft = 0;
  $('files').hidden = agent && !clip;
}
$('frame-data').ontoggle = () => {
  const clip = design?.options.clip;
  $('frame-json').value =
    $('frame-data').open && clip && canExport() ? JSON.stringify(clip, null, 2) : '';
};
function updateActions() {
  const ready = canExport();
  for (const id of [
    'action',
    'copy',
    'code',
    'agent',
    'copyagent',
    'copyinstall',
    'zip',
    'preview',
  ])
    $(id).disabled = !ready;
  $('downloadjson').disabled = !ready || !design.options.clip;
  $('manual').hidden = true;
  $('selection').value = '';
  tell('');
  panel();
}
function updateMedia(success) {
  if (mode !== 'media') return;
  if (success) return navigate('custom');
  media.display();
  $('restore-clip').disabled = media.busy;
  updateActions();
}
function motionColors(stock) {
  return { color: ink, background: stock === 'white' ? '#ffffff' : '#000000' };
}
function applyInk(value) {
  ink = value;
  if (mode === 'word') return render();
  // Ink is presentation only. Keep the player, its clock and the exact frame.
  const stock = paint();
  if (design) design = { ...design, options: { ...design.options, ...motionColors(stock) } };
  updateActions();
}
function paint() {
  const stock = proofStock(ink, mode !== 'word');
  $('picker').value = ink;
  $('hex').textContent = ink.toUpperCase();
  Array.from($('inks').children).forEach((b, i) =>
    b.setAttribute('aria-pressed', String(Object.values(colors)[i] === ink)),
  );
  $('advice').textContent = mode === 'word' ? 'Transparent SVG' : `HTML: ${stock}`;
  $('action').title =
    mode === 'word'
      ? 'Transparent SVG. No scripts or external fonts.'
      : `Standalone animation on a ${stock} background. No network required.`;
  return stock;
}
const limit = 36;
let lastText = '';
// Name the first character that cannot be drawn, with its plain form if it has one.
function unsupported(raw) {
  const [char] = raw.normalize('NFC').match(/[^ -~]\p{M}*/u);
  if (/^[\p{C}\p{Z}]/u.test(char)) return 'Remove the invisible or special space to use ASCII.';
  const punctuation = { '‘': "'", '’': "'", '“': '"', '”': '"', '–': '-', '—': '-' };
  const plain = punctuation[char] ?? char.normalize('NFKD').replace(/\p{M}/gu, '');
  const advice = /^[!-~]+$/.test(plain)
    ? `Try ${plain}`
    : 'Use English letters, numbers or punctuation.';
  return `${char} isn’t available in ASCII. ${advice}`;
}
// While the entry is invalid, keep the last good artwork for reference. It is
// dimmed, hidden from assistive technology and never exported.
function drawStale() {
  const { svg, columns, lines } = wordmark({ text: lastText, font: typecase.font(), color: ink });
  const art = new DOMParser().parseFromString(svg, 'image/svg+xml').documentElement;
  art.removeAttribute('role');
  art.removeAttribute('aria-label');
  art.setAttribute('aria-hidden', 'true');
  art.setAttribute('class', 'stale');
  $('picture').replaceChildren(art);
  setGrid(columns, lines);
  $('info').textContent = `Still showing ${lastText}`;
}
function drawWord(stock) {
  const input = $('name');
  const raw = input.value;
  const text = raw.trim();
  const count = raw.length;
  $('count').textContent = `${count} / ${limit}`;
  $('count').classList.toggle('over', count > limit);
  let error = '';
  if (!text) error = 'Enter a name or short phrase.';
  else if (count > limit)
    error = `Remove ${count - limit} character${count - limit === 1 ? '' : 's'} to fit the ${limit}-character limit.`;
  else if (/[^ -~]/.test(raw))
    error = unsupported(raw);
  if (!error) {
    try {
      const options = { text, font: typecase.font(), color: ink };
      const { svg, columns, lines } = wordmark(options);
      const filename =
        (text
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/^-|-$/g, '') || 'wordmark') + '.svg';
      design = { options, svg, columns, lines, filename, stock };
      $('picture').replaceChildren(
        new DOMParser().parseFromString(svg, 'image/svg+xml').documentElement,
      );
      setGrid(columns, lines);
      lastText = text;
      $('info').textContent = `${columns} columns × ${lines} rows`;
    } catch (e) {
      error = e.message;
    }
  }
  input.setAttribute('aria-invalid', String(!!error));
  $('text-error').textContent = error;
  if (error) {
    design = null;
    if (text && lastText) drawStale();
    else {
      setGrid();
      $('info').textContent = '';
    }
  }
}
function drawMotion(stock) {
  const isClip = mode === 'media';
  const id = isClip ? media.id : presetPicker.value;
  const options = {
    ...(isClip
      ? { clip: media.clip, label: id === 'drift' ? 'Drifting jellyfish' : 'Converted ASCII clip' }
      : { preset: id, columns: Number($('density').value) }),
    interactive: $('effect').value === 'on',
    ...motionColors(stock),
  };
  const source = sceneSource(options);
  design = { options, filename: id + '.html' };
  $('info').textContent = isClip
    ? `${source.frames.length} frames`
    : options.interactive
      ? 'Move across the animation'
      : presets[id];
  $('readout').textContent = `${source.width} columns × ${source.height} rows`;
  player = createAscii($('picture'), {
    src: source,
    autoplay: false,
    loop: true,
    effect: options.interactive ? repel() : undefined,
    label: sceneLabel(options),
  });
  play();
  setGrid(source.width, source.height);
}
function render() {
  player?.destroy();
  player = null;
  $('picture').replaceChildren();
  design = null;
  const word = mode === 'word',
    isClip = mode === 'media',
    missing = isClip && !media.clip;
  const stock = paint();
  for (const id of ['word', 'ring', 'media'])
    $(`tab-${id}`).setAttribute('aria-pressed', String(mode === id));
  for (const id of ['textfield', 'fontfield']) $(id).hidden = !word;
  for (const id of ['toggle', 'effectfield', 'preview', 'readout']) $(id).hidden = word || missing;
  for (const id of ['presetbar', 'densityfield']) $(id).hidden = mode !== 'ring';
  for (const id of ['clipbar', 'downloadjson']) $(id).hidden = !isClip;
  if (isClip) media.display();
  $('restore-clip').disabled = media.busy;
  $('canvas').classList.toggle('motion', !word);
  if (mode === 'ring') presetPicker.show();
  $('actionLabel').textContent = word ? 'Download SVG' : 'Download HTML';
  $('missing-clip').hidden = !missing;
  $('advice').hidden = missing;
  if (word) drawWord(stock);
  else if (missing) {
    setGrid();
    $('info').textContent = 'No clip selected';
  } else drawMotion(stock);
  updateActions();
}
function route() {
  const hash = location.hash.slice(1);
  if (Object.hasOwn(presets, hash)) {
    mode = 'ring';
    presetPicker.value = hash;
  } else if (hash === 'drift' || hash === 'custom' || hash === 'media') {
    mode = 'media';
    media.select(hash);
  } else mode = 'word';
  render();
  if (hash === 'fonts') typecase.open();
  else typecase.close();
}
function navigate(next) {
  if (location.hash !== '#' + next) history.pushState(null, '', '#' + next);
  route();
}
window.addEventListener('hashchange', route);
// Button IDs differ from the URL fragments, so a link never focuses a button.
$('tab-word').onclick = () => navigate('word');
$('tab-ring').onclick = () => navigate(presetPicker.value);
$('tab-media').onclick = () => navigate(media.id);
for (const k of ['drift', 'custom']) $(`clip-${k}`).onclick = () => navigate(k);
for (const k of ['name', 'density', 'effect']) $(k).oninput = render;
$('name').addEventListener('input', pica.edit);
$('panel').addEventListener('change', (event) => {
  if (event.target.matches('select, input[type=color], [name=preset]')) pica.edit();
});
$('inks').addEventListener('click', pica.edit);
$('toggle').onclick = () => {
  paused = !paused;
  play();
};
motion.onchange = () => {
  paused = motion.matches;
  play();
};
$('restore-clip').onclick = () => $('import').click();
$('preview').onclick = () => previewHtml(design.options);
// Confirm on the button itself. The status line can be below the screen.
const confirming = new Map();
function acknowledge(button, message) {
  confirming.get(button)?.();
  const label = document.createTreeWalker(button, NodeFilter.SHOW_TEXT, (node) =>
    node.data.trim() ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_SKIP,
  );
  const node = label.nextNode();
  const original = node.data;
  button.style.minWidth = `${button.offsetWidth}px`;
  node.data = message;
  function restore() {
    clearTimeout(timer);
    confirming.delete(button);
    button.style.minWidth = '';
    // A label that changed in the meantime has replaced this node.
    node.data = original;
  }
  const timer = setTimeout(restore, 1800);
  confirming.set(button, restore);
}
function save(button, file, data, type) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([data], { type }));
  a.download = file;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 30000);
  tell(`Saved ${file}`);
  acknowledge(button, 'Saved ✓');
  pica.print();
}
async function copy(button, text) {
  const original = design;
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    if (!canExport() || original !== design) return;
    $('manual').hidden = false;
    $('selection').value = text;
    $('selection').focus();
    $('selection').select();
    tell('Clipboard unavailable. Use your copy shortcut on the selected text.');
    return;
  }
  if (!canExport() || original !== design) return;
  $('manual').hidden = true;
  tell('Copied.');
  acknowledge(button, 'Copied ✓');
  pica.print();
}
$('downloadjson').onclick = () =>
  save($('downloadjson'), `${media.id}.json`, JSON.stringify(design.options.clip), 'application/json');
$('action').onclick = () =>
  save(
    $('action'),
    design.filename,
    design.svg ?? documentHtml(design.options),
    design.svg ? 'image/svg+xml' : 'text/html',
  );
$('copy').onclick = () => copy($('copy'), design.svg ?? htmlFragment(design.options));
function closePanel() {
  const trigger = $(open);
  open = '';
  $('manual').hidden = true;
  panel();
  trigger?.focus();
}
$('close').onclick = closePanel;
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && !document.querySelector('dialog[open]') && !$('prompt').hidden)
    closePanel();
});
for (const k of ['agent', 'code'])
  $(k).onclick = () => {
    open = open === k ? '' : k;
    tell('');
    $('manual').hidden = true;
    panel();
    if (open) {
      $('prompt').scrollIntoView({ block: 'nearest' });
      $('copyagent').focus({ preventScroll: true });
    }
  };
for (const k of ['react', 'vanilla'])
  $(k).onclick = () => {
    react = k === 'react';
    $('manual').hidden = true;
    panel();
  };
$('copyagent').onclick = () =>
  copy(
    $('copyagent'),
    open === 'code' && design.options.clip ? handoff(design, react, false).code : $('task').value,
  );
$('copyinstall').onclick = () => copy($('copyinstall'), install);
$('zip').onclick = () => {
  const { options, svg, filename } = design;
  const stem = filename.split('.')[0];
  const { file, code, agent, instructions, asset } = handoff(design, react, true);
  const files = {
    [filename]: strToU8(svg ?? documentHtml(options)),
    [file]: strToU8(code),
    'AGENT.txt': strToU8(agent),
    'README.txt': strToU8(
      `Open ${filename} in your browser. No installation needed.\n\nFor ${file}:\n${install}\n${instructions}\nAGENT.txt includes placement and verification steps.`,
    ),
  };
  if (asset) files[asset] = strToU8(JSON.stringify(options.clip));
  save($('zip'), stem + '.zip', zipSync(files, { level: 1 }), 'application/zip');
};
route();
