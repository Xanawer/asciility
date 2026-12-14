import { createAscii } from 'asciility';
import { presets } from 'asciility/presets';
import { sceneSource, sceneLabel } from 'asciility/embed';
import { repel } from 'asciility/effects';
import { convertMedia } from 'asciility/convert';
import { wordmark, documentHtml, htmlFragment } from '../dist/exports.js';
import { zipSync, strToU8 } from 'fflate';
import { handoff, install } from './handoff.js';
import drift from './drift.json';

const $ = (id) => document.getElementById(id);
const colors = { Mint: '#8aefe0', White: '#fbfaff', Lilac: '#d5c7ff', Ink: '#211d34' };
const motion = matchMedia('(prefers-reduced-motion: reduce)');
const clips = { drift };
let ink = colors.Mint,
  paused = motion.matches,
  mode = 'word',
  selected = 'drift',
  player,
  design,
  open = '',
  react = true;
$('install').textContent = install;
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
  $('status').textContent = text;
  $('status').classList.toggle('bad', error);
}
function play() {
  if (!player) return;
  if (paused) player.pause();
  else player.play();
  $('toggle').textContent = paused ? 'Play' : 'Pause';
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
  const background = ink === colors.Ink ? '#faf9ff' : '#13111d';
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
  for (const id of ['clipbar', 'uploadnote']) $(id).hidden = !media;
  $('progress').hidden = !media || !$('progress').textContent;
  $('panel').classList.toggle('is-clip', media);
  $('canvas').classList.toggle('light', ink === colors.Ink);
  $('picture').classList.toggle('motion', !word);
  $('action').textContent = word ? 'Download SVG' : 'Download HTML';
  $('advice').textContent = word
    ? 'Transparent SVG · No script, package or webfont required.'
    : 'Standalone HTML · Includes the player and animation. No install or network needed.';
  if (word) {
    const text = $('name').value.trim(),
      font = $('font').value;
    try {
      const options = { text, font, color: ink };
      const { svg, columns, lines } = wordmark(options);
      const filename =
        (text
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/^-|-$/g, '') || 'wordmark') + '.svg';
      design = { options, svg, columns, lines, filename, background };
      $('picture').replaceChildren(
        new DOMParser().parseFromString(svg, 'image/svg+xml').documentElement,
      );
      $('info').textContent = `${columns} columns × ${lines} rows`;
      if (columns > 130) tell('This is a wide design. Check legibility on a phone.');
    } catch (e) {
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
    design = { options, filename: id + '.html', background };
    $('info').textContent = media
      ? `${source.frames.length} frames · ${source.width} × ${source.height}`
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
for (const k of ['name', 'font', 'density', 'effect']) $(k).oninput = render;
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
        $('progress').textContent = `Converting locally · ${i} / ${count}`;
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
}
async function copy(text) {
  try {
    await navigator.clipboard.writeText(text);
    $('manual').hidden = true;
    tell('Copied.');
  } catch {
    $('manual').hidden = false;
    $('selection').value = text;
    $('selection').focus();
    $('selection').select();
    tell('Clipboard unavailable. Use your copy shortcut on the selected text.');
  }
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
for (const k of ['agent', 'code'])
  $(k).onclick = () => {
    open = open === k ? '' : k;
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
