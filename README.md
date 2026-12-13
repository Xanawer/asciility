[![Asciility: an ASCII jellyfish converted from video and a rotating torus that responds to the pointer. Open the interactive playground.](https://raw.githubusercontent.com/Xanawer/asciility/main/docs/asciility.gif)](https://xanawer.github.io/asciility/)

<p align="center">
  <a href="https://xanawer.github.io/asciility/"><strong>Open the playground ↗</strong></a> ·
  <a href="#install">Install</a> ·
  <a href="#javascript">JavaScript</a> ·
  <a href="#react-and-nextjs">React</a> ·
  <a href="#api">API</a>
</p>

**Asciility** turns a short video, a GIF, or a function of time into animated text. The player draws each frame in a single responsive `<pre>`. It has no runtime dependencies and pauses when the animation scrolls out of view.

- **[Drift](https://xanawer.github.io/asciility/)** plays a four-second jellyfish video as 72 text frames. Try **Import clip** with your own file. Conversion happens in your browser.
- **[Torus](https://xanawer.github.io/asciility/#torus)** draws a rotating ring from math alone. Move your pointer through it, then switch **Repel** off to see the difference.

## Try it in HTML

Paste this into an HTML file and open it in your browser. No build step or package manager required.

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

To use your own animation, open the [playground](https://xanawer.github.io/asciility/), choose **Import clip**, then click **JSON**. Save the download in your site's public folder and change `src` to its URL. Serve local clips over HTTP rather than `file:`.

## Install

This ESM alpha installs directly from GitHub Pages, not the npm registry:

```sh
npm install https://xanawer.github.io/asciility/asciility-0.1.0-alpha.0.tgz
```

The package includes TypeScript declarations. React and the converter are optional peers. A plain JavaScript site needs neither.

## JavaScript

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

## React and Next.js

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

## Convert a GIF or video

Use the [playground](https://xanawer.github.io/asciility/) for a one-off conversion. To add an importer to your own app, install the MIT-licensed [asciify-engine](https://github.com/ayangabryl/asciify-engine) shape matcher alongside Asciility:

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

| Method      | Behavior                                                                                          |
| ----------- | ------------------------------------------------------------------------------------------------- |
| `pause()`   | Freeze the current frame.                                                                         |
| `play()`    | Resume, restart a finished clip, or retry a failed URL.                                           |
| `seek(ms)`  | Jump to elapsed milliseconds. Loops wrap, one-shots clamp, and paused players stay paused.        |
| `destroy()` | Stop work and remove the vanilla JS surface. React and the HTML element handle their own cleanup. |

Explicit playback controls can override reduced motion. In React, pass a ref of type `AsciiControls` to use `play`, `pause` and `seek`. Changing `src`, `poster`, `loop`, `autoplay`, `effect` or `onError` remounts playback.

<details>
<summary><strong>Self-host the HTML player</strong></summary>

Import `asciility/element` once from your app's JS entry. Alternatively, copy `node_modules/asciility/dist/ascii-player.js` into your public folder and load it directly:

```html
<script src="/ascii-player.js" defer></script>
<ascii-player src="/drift.json" autoplay loop label="Jellyfish"></ascii-player>
```

The element uses boolean HTML attributes. `autoplay` and `loop` default to off. It supports `color`, `label` and playback controls. Listen for `error` and read `event.detail` for loading errors.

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
npm install ./asciility-0.1.0-alpha.0.tgz
```

`npm run pages` builds the public playground, HTML player, sample clip and package archive in `site/`. The offline playground uses the same public imports. Its embedded clip and converter are not part of the player bundle.
