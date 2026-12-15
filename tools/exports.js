import standalone from './standalone.js';
import { layout, renderText, toSvg } from './lettering.js';

// A frame or label may contain delimiters such as </script>. Keep it data.
function js(value) {
  return JSON.stringify(value)
    .replaceAll('<', '\\u003c')
    .replaceAll('>', '\\u003e')
    .replaceAll('&', '\\u0026');
}
export function htmlFragment(scene) {
  return `<div></div><script type="application/json">${js(scene)}</script><script>${standalone}</script>`;
}
export function documentHtml(scene) {
  return `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>ASCII animation</title><body style="margin:0"><main>${htmlFragment(scene)}</main></body></html>`;
}

// A snippet embeds the clip. A ZIP can use an adjacent JSON file instead,
// keeping both the source file and the agent's context small.
function clipCode(clip, asset) {
  if (!clip) return '';
  if (asset) return `import frames from './${asset}';\n`;
  return `\nconst frames = ${js(clip)};\n`;
}
// Never serialize a face's full glyph table into a code snippet.
function fontCode(font) {
  return typeof font === 'string'
    ? { load: '', value: js(font) }
    : {
        load: `import face from 'asciility/fonts/${font.id}';\n`,
        value: 'face',
      };
}
export function component(scene, asset) {
  if (scene.font?.source === 'figlet') {
    // Only export the final drawing. Imported faces are private to the editor.
    const art = renderText(scene.text, scene.font);
    return `import { AsciiText } from 'asciility/text';

const art = ${js(art)};
export default function Wordmark() {
  return <AsciiText art={art} label={${js(scene.text)}} color={${js(scene.color)}} style={{ fontWeight: 'bold' }} />;
}`;
  }
  if ('text' in scene) {
    const { load, value } = fontCode(scene.font);
    return `import { AsciiText } from 'asciility/text';
${load}
export default function Wordmark() {
  return <AsciiText text={${js(scene.text)}} font={${value}} color={${js(scene.color)}} />;
}`;
  }
  const { clip, ...opts } = scene;
  const attributes = Object.entries(opts)
    .map(([key, value]) => `${key}={${js(value)}}`)
    .join('\n      ');
  return `import { AsciiScene } from 'asciility/react';
${clipCode(clip, asset)}
export default function AsciiArtwork() {
  return (
    <AsciiScene
      ${clip ? 'clip={frames}\n      ' : ''}${attributes}
    />
  );
}`;
}
export function javascript(scene, asset) {
  if (scene.font?.source === 'figlet') {
    const art = renderText(scene.text, scene.font);
    return `import { toSvg } from 'asciility/lettering';

const svg = toSvg(${js({ art, label: scene.text, color: scene.color })});
document.body.insertAdjacentHTML('beforeend', svg);`;
  }
  if ('text' in scene) {
    const { load, value } = fontCode(scene.font);
    return `import { toSvg } from 'asciility/lettering';
${load}
const svg = toSvg({ text: ${js(scene.text)}, font: ${value}, color: ${js(scene.color)} });
document.body.insertAdjacentHTML('beforeend', svg);`;
  }
  const { clip, ...opts } = scene;
  return `import { mountScene } from 'asciility/embed';
${clipCode(clip, asset)}
const host = document.createElement('div');
document.body.append(host);
const player = mountScene(host, {
  ${clip ? 'clip: frames,\n  ' : ''}${Object.entries(opts)
    .map(([key, value]) => `${key}: ${js(value)}`)
    .join(',\n  ')}
});
// To remove it: player.destroy(); host.remove();`;
}
export function wordmark(options) {
  const { width, height } = layout(options);
  return { svg: toSvg(options), columns: width / 6, lines: height / 11 };
}
