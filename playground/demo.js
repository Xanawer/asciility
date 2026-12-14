import { createAscii } from 'asciility';
import { toSvg } from 'asciility/lettering';
import { mountPica } from './pica.js';
import { proofStock, setGrid } from './proof.js';
import { presets } from 'asciility/presets';
import { sceneSource, sceneLabel } from 'asciility/embed';
import { repel } from 'asciility/effects';
import { convertMedia } from 'asciility/convert';
import { wordmark, documentHtml, htmlFragment } from '../dist/exports.js';
import { zipSync, strToU8 } from 'fflate';
import { handoff, install } from './handoff.js';
import drift from './drift.json';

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
const clips = { drift };
let ink = colors.Vermilion,
  paused = motion.matches,
  mode = 'word',
  selected = 'drift',
  player,
  design,
  open = '',
  react = true;
$('install').textContent = install;
const faces = document.querySelectorAll('[name="font"]');
for (const face of faces) {
  const sample = toSvg({ text: 'Aa', font: face.value, label: '' });
  face.nextElementSibling.replaceChildren(
    new DOMParser().parseFromString(sample, 'image/svg+xml').documentElement,
  );
  face.onchange = render;
}
$('picker').oninput = () => {
  ink = $('picker').value;
  render();
};
for (const [name, value] of Object.entries(colors)) {
  const b = document.createElement('button');
  b.setAttribute('aria-label', name);
  b.title = name;
  b.style.setProperty('--color', value);
  b.onclick = () => {
    ink = value;
    render();
  };
  $('inks').append(b);
}
for (const [id, name] of Object.entries(presets)) $('preset').add(new Option(name, id));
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
function panel() {
  const agent = open === 'agent';
  for (const k of ['agent', 'code'])
    $(k).setAttribute('aria-expanded', String(!!design && open === k));
  $('prompt').hidden = !open || !design;
  if ($('prompt').hidden) {
    $('task').value = '';
    return;
  }
  const example = handoff(design, react, agent);
  const clip = !!design.options.clip;
  $('targets').hidden = agent && !!design.svg;
  $('heading').textContent = agent ? 'Agent instructions' : 'Embed code';
  $('react').setAttribute('aria-pressed', String(react));
  $('vanilla').setAttribute('aria-pressed', String(!react));
  $('setup').hidden = agent;
  $('copyagent').textContent = agent ? 'Copy for agent' : 'Copy code';
  $('instructions').textContent = !agent
    ? example.instructions
    : design.svg
      ? 'Tell your agent where to place the wordmark. The SVG is included.'
      : clip
        ? 'Attach the ZIP below with these instructions. Your agent needs the JSON file inside.'
        : 'Tell your agent where to place it. The instructions include setup, code and checks.';
  $('task').wrap = agent ? 'soft' : 'off';
  $('task').value = agent ? example.agent : example.code;
  $('task').scrollTop = 0;
  $('task').scrollLeft = 0;
  $('files').hidden = agent && !clip;
}
function render() {
  player?.destroy();
  player = null;
  $('picture').replaceChildren();
  design = null;
  const word = mode === 'word',
    media = mode === 'media';
  const stock = proofStock(ink);
  const background = stock === 'white' ? '#ffffff' : '#000000';
  $('picker').value = ink;
  $('hex').textContent = ink.toUpperCase();
  tell('');
  $('manual').hidden = true;
  for (const id of ['word', 'ring', 'media'])
    $(id).setAttribute('aria-pressed', String(mode === id));
  for (const id of ['drift', 'custom']) $(id).setAttribute('aria-pressed', String(selected === id));
  Array.from($('inks').children).forEach((b, i) =>
    b.setAttribute('aria-pressed', String(Object.values(colors)[i] === ink)),
  );
  for (const id of ['textfield', 'fontfield']) $(id).hidden = !word;
  for (const id of ['toggle', 'effectfield']) $(id).hidden = word;
  for (const id of ['presetbar', 'densityfield']) $(id).hidden = mode !== 'ring';
  for (const id of ['clipbar', 'downloadjson']) $(id).hidden = !media;
  $('progress').hidden = !media || !$('progress').textContent;
  $('readout').hidden = word;
  $('canvas').classList.toggle('motion', !word);
  $('actionLabel').textContent = word ? 'Download SVG' : 'Download HTML';
  $('action').title = word
    ? 'Transparent SVG. No scripts or external fonts.'
    : `Standalone animation on a ${stock} background. No network required.`;
  $('advice').hidden = !word;
  if (word) {
    const text = $('name').value.trim(),
      font = document.querySelector('[name=font]:checked').value;
    try {
      const options = { text, font, color: ink };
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
      $('info').textContent = `${columns} columns × ${lines} rows`;
      if (columns > 130) tell('This is a wide design. Check legibility on a phone.');
    } catch (e) {
      setGrid();
      $('info').textContent = '';
      tell(text ? e.message : 'Enter a name or short phrase.', true);
    }
  } else {
    const id = media ? selected : $('preset').value;
    const options = {
      ...(media
        ? { clip: clips[id], label: id === 'drift' ? 'Drifting jellyfish' : 'Converted ASCII clip' }
        : { preset: id, columns: Number($('density').value) }),
      interactive: $('effect').value === 'on',
      color: ink,
      background,
    };
    const source = sceneSource(options);
    design = { options, filename: id + '.html' };
    $('info').textContent = media
      ? `${source.frames.length} frames`
      : options.interactive
        ? 'Move across the animation'
        : presets[id];
    $('readout').textContent = `${source.width} columns × ${source.height} rows`;
    player = createAscii($('picture'), {
      src: source,
      color: ink,
      autoplay: false,
      loop: true,
      effect: options.interactive ? repel() : undefined,
      label: sceneLabel(options),
    });
    play();
    setGrid(source.width, source.height);
  }
  for (const k of ['action', 'copy', 'agent', 'code']) $(k).disabled = !design;
  panel();
}
function route() {
  const hash = location.hash.slice(1);
  if (Object.hasOwn(presets, hash)) {
    mode = 'ring';
    $('preset').value = hash;
  } else if (hash === 'drift' || hash === 'custom' || hash === 'media') {
    mode = 'media';
    selected = hash === 'custom' && clips.custom ? 'custom' : 'drift';
  } else mode = 'word';
  render();
}
function navigate(next) {
  if (location.hash !== '#' + next) history.pushState(null, '', '#' + next);
  route();
}
window.addEventListener('hashchange', route);
$('word').onclick = () => navigate('word');
$('ring').onclick = () => navigate($('preset').value);
$('media').onclick = () => navigate(selected);
$('preset').onchange = () => navigate($('preset').value);
for (const k of ['drift', 'custom']) $(k).onclick = () => navigate(k);
for (const k of ['name', 'density', 'effect']) $(k).oninput = render;
$('name').addEventListener('input', pica.edit);
$('panel').addEventListener('change', (event) => {
  if (event.target.matches('select, input[type=radio], input[type=color]')) pica.edit();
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
$('import').onclick = () => $('file').click();
$('file').onchange = async () => {
  const file = $('file').files[0];
  if (!file) return;
  $('file').value = '';
  $('import').disabled = true;
  $('progress').hidden = false;
  $('progress').textContent = 'Reading clip…';
  try {
    clips.custom = await convertMedia(file, {
      onProgress: (i, count) => {
        $('progress').textContent = `Converting frame ${i} of ${count}`;
      },
    });
    $('custom').hidden = false;
    $('progress').textContent = '';
    $('progress').hidden = true;
    selected = 'custom';
    if (mode === 'media') navigate('custom');
  } catch (e) {
    $('progress').textContent = e.message;
  } finally {
    $('import').disabled = false;
  }
};
function save(file, data, type) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([data], { type }));
  a.download = file;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 30000);
  tell(`Saved ${file}`);
  pica.print();
}
async function copy(text) {
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    $('manual').hidden = false;
    $('selection').value = text;
    $('selection').focus();
    $('selection').select();
    tell('Clipboard unavailable. Use your copy shortcut on the selected text.');
    return;
  }
  $('manual').hidden = true;
  tell('Copied.');
  pica.print();
}
$('downloadjson').onclick = () =>
  save(`${selected}.json`, JSON.stringify(clips[selected]), 'application/json');
$('action').onclick = () =>
  save(
    design.filename,
    design.svg ?? documentHtml(design.options),
    design.svg ? 'image/svg+xml' : 'text/html',
  );
$('copy').onclick = () => copy(design.svg ?? htmlFragment(design.options));
function closePanel() {
  const trigger = $(open);
  open = '';
  $('manual').hidden = true;
  panel();
  trigger?.focus();
}
$('close').onclick = closePanel;
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && !$('prompt').hidden) closePanel();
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
$('copyagent').onclick = () => copy($('task').value);
$('copyinstall').onclick = () => copy(install);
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
  save(stem + '.zip', zipSync(files, { level: 1 }), 'application/zip');
};
route();
