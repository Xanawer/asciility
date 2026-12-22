[![Asciility: an ASCII jellyfish converted from video and a rotating torus that responds to the pointer. Open the interactive playground.](https://raw.githubusercontent.com/Xanawer/asciility/main/docs/asciility.gif)](https://xanawer.github.io/asciility/)

<p align="center">
  <a href="https://xanawer.github.io/asciility/"><strong>Open the playground ↗</strong></a> ·
  <a href="#install">Install</a> ·
  <a href="#javascript">JavaScript</a> ·
  <a href="#react-and-nextjs">React</a> ·
  <a href="#api">API</a>
</p>

**Asciility** turns a name into an SVG and a GIF, short video or mathematical pattern into a responsive ASCII animation. Download a finished file, or control playback from your site. The player uses a single `<pre>`, needs no runtime dependencies and pauses offscreen.

| I want to… | Start here |
| --- | --- |
| Put my name in ASCII on a page | [Type a wordmark](https://xanawer.github.io/asciility/#word) and download the SVG. No script or webfont. |
| Compare typefaces | [Open the specimen book](https://xanawer.github.io/asciility/#fonts). Search 64 faces by name or narrow them down by style. |
| Use my own FIGlet font | [Import a .flf file](#import-a-figlet-font) or [download Pica Press](https://xanawer.github.io/asciility/pica-press.flf) to try it. |
| Embed an interactive animation | [Try the ring](https://xanawer.github.io/asciility/#torus), choose from ten presets, then **Copy HTML** or **Download HTML**. The player is included. |
| Convert a GIF or video | [Try Drift](https://xanawer.github.io/asciility/#drift) (72 frames in 4 seconds) or choose **Import clip**. Conversion happens in your browser. |
| Use React or JavaScript | Choose **View code**. Copy the install command and the example. Clip snippets include their frames. |
| Give a design to a coding agent | Choose **Give to agent**, copy the instructions and specify where it goes. For a clip, attach the ZIP too. The frames stay out of the prompt. |

[Agent guide](https://xanawer.github.io/asciility/llms.txt) · [Preset catalog](https://xanawer.github.io/asciility/catalog.json) · [CLI](#cli) · [Font and library credits](THIRD_PARTY.md)

## Try it in HTML

For a hosted example, paste this into an HTML file and open it in your browser. For an offline file, use **Download HTML** in the playground.

```html
<script src="https://xanawer.github.io/asciility/ascii-player.js" defer></script>
<ascii-player
  src="https://xanawer.github.io/asciility/drift.json"
  label="A drifting jellyfish"
  style="max-width: 36rem; background: #101014; color: #c5b3ff"
  autoplay
  loop
></ascii-player>
```

To use your own animation, open [GIF / Video](https://xanawer.github.io/asciility/#drift), choose **Import clip**, then click **JSON**. Save the download in your site's public folder and change `src` to its URL. Serve local clips over HTTP rather than `file:`.

### Meet Pica

<a href="https://xanawer.github.io/asciility/#word"><img align="right" width="180" src="https://raw.githubusercontent.com/Xanawer/asciility/main/docs/pica.gif" alt="Pica the Print Shop cat printing a little heart receipt"></a>

Tap Pica above the paper in [Print Shop](https://xanawer.github.io/asciility/#word) to print a heart. Pica also reacts when you type, copy or download. The cat stays out of your exports. Choose **Hide Pica** in the footer for a quiet workspace.

To play Pica on your own site, use [pica.json](https://xanawer.github.io/asciility/pica.json) with the HTML player. The clip loops in one ink. The playground uses two inks and plays each reaction once.

```html
<script src="https://xanawer.github.io/asciility/ascii-player.js" defer></script>
<ascii-player
  src="https://xanawer.github.io/asciility/pica.json"
  label="Pica, a cat printing a heart"
  style="max-width: 12rem"
  autoplay loop
></ascii-player>
```

## Install

This ESM alpha installs directly from GitHub Pages, not the npm registry:

```sh
npm install https://xanawer.github.io/asciility/asciility-0.1.0-alpha.6.tgz
```

The package includes TypeScript declarations. React and the converter are optional peers. A plain JavaScript site needs neither.

## CLI

After installing, run these from the project root. The CLI uses Node 22.15+ and writes to stdout unless you pass `-o`. It refuses to overwrite files.

```sh
npx asciility list --json
npx asciility fonts
npx asciility text "Pica" --font slant -o slant.svg
npx asciility text "James Lim" --font big-money -o name.svg
npx asciility preset torus --interactive -o ring.html
npx asciility add waves -o AsciiArtwork.tsx
```

`add` generates React source. Import the component where you want it. For a one-off SVG without adding anything to your dependencies:

```sh
npm exec --package=https://xanawer.github.io/asciility/asciility-0.1.0-alpha.6.tgz -- asciility text "Hi" -o hi.svg
```

For local conversion, install Playwright alongside Asciility and use a short clip. The CLI runs Chromium with network requests blocked. `embed` packages the JSON and player into a single HTML file.

```sh
npm install -D playwright
npx playwright install chromium
npx asciility convert movie.mp4 --columns 112 -o movie.json
npx asciility embed movie.json --interactive -o movie.html
```

## JavaScript

In a bundled JavaScript app, run this after the page body exists. `mountScene` adds a player and a pause button. It starts on a still frame when the visitor prefers reduced motion.

```js
import { mountScene } from 'asciility/embed';

const host = document.createElement('div');
document.body.append(host);
const scene = mountScene(host, { preset: 'waves', interactive: true });
// On unmount: scene.destroy(); host.remove();
```

<details>
<summary><strong>Control the player directly</strong></summary>

Give the player a host element. Set its height to fit a specific layout, or let the animation's aspect ratio determine the height.

```html
<div id="hero"></div>
```

```js
import { createAscii } from 'asciility';
import { torus } from 'asciility/presets';
import { repel } from 'asciility/effects';

const player = createAscii('#hero', {
  src: torus({ columns: 96 }),
  effect: repel({ radius: 10 }),
  color: '#c5b3ff',
  label: 'A rotating ring',
});
// Call player.destroy() when removing the animation.
```

`repel()` pushes characters away from the pointer. Its radius is in character columns. Replace `torus(...)` with `'/drift.json'` to apply the same effect to the [jellyfish clip](https://xanawer.github.io/asciility/drift.json).

</details>

## React and Next.js

```tsx
import { AsciiText } from 'asciility/text';
import { AsciiScene } from 'asciility/react';

export default function Hero() {
  return (
    <section>
      <h1><AsciiText text="James Lim" /></h1>
      <AsciiScene preset="torus" interactive />
    </section>
  );
}
```

`AsciiScene` includes the poster, playback controls and reduced-motion behavior. Pass either `preset` and optional `columns`, or `clip` with imported JSON. Set `color`, `background`, `label` and `interactive` as needed. `AsciiTorus` is shorthand for `AsciiScene` with the `torus` preset. A clip saved with `loop: false` plays once, then the button offers to play it again. All ten presets run without media files:

`torus` · `waves` · `orbit` · `helix` · `ripple` · `terrain` · `globe` · `rain` · `tunnel` · `plasma`

<details>
<summary><strong>Customize generators and effects</strong></summary>

React 18+ is an optional peer. The `/react` module includes the `use client` directive. For a client-side animation, keep the generator and effect outside the component so re-renders don't restart playback.

```tsx
'use client';

import { Ascii } from 'asciility/react';
import { torus } from 'asciility/presets';
import { repel } from 'asciility/effects';

const ring = torus();
const push = repel();

export default function Hero() {
  return <Ascii src={ring} effect={push} label="A rotating ring" />;
}
```

</details>

<details>
<summary><strong>Next.js: show a poster before hydration</strong></summary>

Save [drift.json](https://xanawer.github.io/asciility/drift.json) in `public/`. In `app/page.tsx`, read the clip on the server and send only the poster and URL to the client.

```tsx
import { Ascii } from 'asciility/react';
import { getPoster } from 'asciility';
import clip from '../public/drift.json'; // server module only

export default function Hero() {
  return <Ascii src="/drift.json" poster={getPoster(clip)} color="#c5b3ff" />;
}
```

The poster appears in the initial HTML. Visitors who prefer reduced motion won't download the full clip unless they explicitly play it. Without a poster, the player needs the clip to show a still.

</details>

## Static ASCII lettering

Type a name in [Print Shop](https://xanawer.github.io/asciility/#word) and choose **Browse 64**. Each specimen shows the same text and its dimensions in columns and rows. Search by name, or filter by Classic, Compact, Block, Slanted, Depth, Script, Framed or Playful. Arrow keys move between specimens. Enter selects a face and Escape cancels.

Use `text` for one line of printable ASCII (up to 256 characters). The three built-in names are `big-money` (Big Money-nw), `standard` and `small`. The default is `big-money`. For any other face, import it by ID and pass the object as `font`:

```tsx
import { AsciiText } from 'asciility/text';
import slant from 'asciility/fonts/slant';

export function Title() {
  return <AsciiText text="James Lim" font={slant} />;
}
```

Find IDs with `npx asciility fonts` or in the [catalog](https://xanawer.github.io/asciility/catalog.json). For a dynamic picker, `import { typefaces } from 'asciility/fonts'` loads the whole set. For one wordmark, use the individual import above or download the SVG. Neither needs the full catalog.

Without React, `renderText` returns plain text and `toSvg` returns an SVG string:

```js
import { renderText, toSvg } from 'asciility/lettering';
import cards from 'asciility/fonts/cards';

const art = renderText('Hi', 'small');
const svg = toSvg({ text: 'Hi', font: cards, color: '#134840' });
```

For an existing drawing, pass `art` instead of `text`:

```tsx
import { AsciiText } from 'asciility/text';

const hello = [
  '#  #  ###',
  '#  #   #',
  '####   #',
  '#  #   #',
  '#  #  ###',
];

export function Greeting() {
  return <AsciiText art={hello} label="Hi" style={{ maxWidth: '16rem' }} />;
}
```

`art` accepts a multiline string or a list of rows. Use `String.raw` for backslashes. Leading spaces and blank rows count, tabs expand to four spaces, and trailing spaces don't affect the grid. Use single-cell ASCII characters.

The SVG fills its container and reserves its aspect ratio in the initial HTML. Each row starts at the same column even under `text-align: right`. Generated text is bold and uses the input as its accessible name. Existing drawings inherit font weight and are decorative unless you supply `label`. Use `label=""` to hide a redundant graphic from screen readers. `asciility/text` works in React Server Components without the animation player. `asciility/react` also exports `AsciiText`.

### Import a FIGlet font

On the [Wordmark tab](https://xanawer.github.io/asciility/#word), choose **Import .flf** or drop files on the page. Print Shop applies the first font. Open **Browse** and filter by **Imported** to compare the others. Select an imported font and choose **Remove font** to forget it. Reloading clears all imports.

Try [Pica Press](https://xanawer.github.io/asciility/pica-press.flf), a seven-row sample drawn for Print Shop. The editor reads up to 12 uncompressed files at a time, each up to 2 MiB. It never uploads them. SVG, HTML, code and ZIP exports carry the finished drawing, not the source font. Check the font's terms before sharing your work.

To make an SVG from a local file, run:

```sh
npx asciility text "James Lim" --font-file ./pica-press.flf -o name.svg
```

To change the text at runtime, pass the file contents to `parseFiglet` once. Use the returned face with `renderText`, `toSvg` or `<AsciiText>`. In a browser, `file` is a `File` from a file input:

```js
import { parseFiglet } from 'asciility/figlet';
import { toSvg } from 'asciility/lettering';

export async function wordmark(file, text) {
  const font = parseFiglet(await file.text(), file.name);
  return toSvg({ text, font });
}
```

The reader uses the 95 printable ASCII entries in full-width layout, without FIGlet smushing or extra Unicode mappings. Use single-cell artwork up to 128 columns by 64 rows per character. Blank entries fall back to the opposite case, then the literal character.

## Convert a GIF or video

Use [GIF / Video](https://xanawer.github.io/asciility/#drift) for a one-off conversion. To add an importer to your own app, install the MIT-licensed [asciify-engine](https://github.com/ayangabryl/asciify-engine) shape matcher alongside Asciility:

```sh
npm install asciify-engine@5.1.36
```

```js
import { convertMedia } from 'asciility/convert';

// `file` is a File from a browser file input.
const clip = await convertMedia(file, { columns: 112, fps: 18, mode: 'shape' });
const json = JSON.stringify(clip);
```

The playback site needs only the JSON and the player. It doesn't need the original video or the converter.

| Input | Timing and limits                                                                            |
| ----- | -------------------------------------------------------------------------------------------- |
| GIF   | Uses the original frame delays. Requires `ImageDecoder` (try Chrome or Edge).                |
| Video | Uses `fps`. Codec support depends on the browser. Try H.264 MP4 or WebM. Audio is discarded. |
| Both  | Up to 12 seconds, 240 frames and 100 MiB. Longer clips fail rather than being silently cut.  |

Choose `mode: 'shape'` to match character strokes or `mode: 'tone'` to match brightness. The converter accepts up to 240 columns and 60 video samples per second. Options also include `posterFrame`, `signal` and `onProgress(completed, total)`.

## API

`createAscii(selectorOrElement, options)` appends a surface without replacing its siblings. JavaScript and React autoplay by default, pause offscreen and in hidden tabs, and respect reduced motion. Omit `label` for decorative artwork.

| Option             | Meaning                                                                                                        |
| ------------------ | -------------------------------------------------------------------------------------------------------------- |
| `src`              | JSON URL, clip object, legacy string array, or generator. Required.                                            |
| `poster`           | `{ width, height, text }` still. Use `getPoster(clip)` to extract one.                                         |
| `autoplay`, `loop` | Set `autoplay: false` to start on the poster. `loop` overrides the clip setting.                               |
| `color`, `label`   | CSS color and accessible description. Text inherits color by default.                                          |
| `effect`           | `(text, { width, height, timeMs, pointer }) => string`. Pointer coordinates are in character cells, or `null`. |
| `onError`          | Callback for URL loading and parsing errors. The poster stays visible.                                         |
| `onEnd`            | Callback when a non-looping animation finishes playing.                                                        |

| Method      | Behavior                                                                                          |
| ----------- | ------------------------------------------------------------------------------------------------- |
| `pause()`   | Freeze the current frame.                                                                         |
| `play()`    | Resume, restart a finished clip, or retry a failed URL.                                           |
| `seek(ms)`  | Jump to elapsed milliseconds. Loops wrap, one-shots clamp, and paused players stay paused.        |
| `destroy()` | Stop work and remove the vanilla JS surface. React and the HTML element handle their own cleanup. |

Explicit playback controls can override reduced motion. In React, pass a ref of type `AsciiControls` to use `play`, `pause` and `seek`. Changing `src`, `poster`, `loop`, `autoplay`, `effect`, `onError` or `onEnd` remounts playback.

<details>
<summary><strong>Self-host the HTML player</strong></summary>

Import `asciility/element` once from your app's JS entry. Alternatively, copy `node_modules/asciility/dist/ascii-player.js` into your public folder and load it directly:

```html
<script src="/ascii-player.js" defer></script>
<ascii-player src="/drift.json" autoplay loop label="Jellyfish"></ascii-player>
```

The element uses boolean HTML attributes. `autoplay` and `loop` default to off. It supports `color`, `label` and playback controls. Changing `color` or `label` keeps playback going. Changing `src`, `autoplay` or `loop` restarts it. Listen for `error` and read `event.detail` for loading errors.

</details>

<details>
<summary><strong>Write a clip by hand</strong></summary>

Only `frames` is required. This example moves a dot across three columns. The first frame lasts 140 ms, and the others use the clip's frame rate.

```json
{
  "version": 1,
  "width": 3,
  "height": 1,
  "fps": 10,
  "loop": true,
  "posterFrame": 1,
  "frames": [{ "text": "o  ", "durationMs": 140 }, { "text": " o " }, { "text": "  o" }]
}
```

`parseClip(value)` validates and normalizes JSON. Unversioned editor objects and arrays of strings still work. Omit dimensions to infer the largest grid. Defaults: 10 fps, loop on, poster index 0.

Per-frame `durationMs` wins over `fps`. Use single-cell monospace glyphs and newline-delimited rows. Text is never inserted as HTML.

</details>

<details>
<summary><strong>Write a generator</strong></summary>

A generator is a plain object with a fixed grid and a `render(timeMs)` function. This one moves a pulse across a line once per second:

```js
const pulse = {
  width: 20,
  height: 1,
  fps: 20,
  durationMs: 1000,
  render(timeMs) {
    const x = Math.min(19, Math.floor(timeMs / 50));
    return '-'.repeat(x) + 'o' + '-'.repeat(19 - x);
  },
};
```

Pass `pulse` as `src`. Return the same string for the same timestamp so seeking and server posters agree.

</details>

## Develop locally

Use Node 22.15+ and npm. From a checkout of [Xanawer/asciility](https://github.com/Xanawer/asciility):

```sh
npm ci
npx playwright install chromium
npm test
npm run playground  # open playground/index.html directly
npm pack            # build the installable tarball
```

To test a local build in another app, copy the `.tgz` into the app's directory and run:

```sh
npm install ./asciility-0.1.0-alpha.6.tgz
```

`npm run pages` builds the public playground, HTML player, sample clip and package archive in `site/`. The offline playground uses the same public imports. Its embedded clip and converter are not part of the player bundle.

## License

[MIT](LICENSE). Bundled fonts and libraries keep their own terms. See [third-party notices](THIRD_PARTY.md).
