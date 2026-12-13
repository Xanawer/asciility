# Asciility

ASCII animation for the modern web.

Play timed text frames or a procedural animation in a responsive `<pre>`. The player has no runtime dependencies. React, pointer effects, the torus preset and browser-based conversion are separate imports.

## Install

This is an ESM alpha. To try the current source, run `npm ci` and `npm pack` in this repository. Copy the resulting `.tgz` into your app directory, then run:

```sh
npm install ./asciility-0.1.0-alpha.0.tgz
```

## First animation

Use a generated torus to try the player without an asset or API key. Give the host a width. The surface fits a fixed-height host or uses the animation's aspect ratio.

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

For a clip, replace `torus(...)` with `'/drift.json'`. Download JSON in the playground and save it in your site's public directory. Use an HTTP server for URLs; local `file:` documents cannot fetch sibling files reliably.

## React and Next.js

React 18+ is an optional peer. The `/react` module includes the `use client` directive. Render it from a server component with a URL and a serializable poster, or pass an in-memory clip from a client component.

```tsx
import { Ascii } from 'asciility/react';
import { getPoster } from 'asciility';
import clip from '../public/drift.json'; // server module only

export default function Hero() {
  return <Ascii src="/drift.json" poster={getPoster(clip)} color="#c5b3ff" />;
}
```

The poster appears in the initial HTML. With a poster, visitors who prefer reduced motion do not fetch the animation until they explicitly play it. Without one, a URL still needs to load to show its first still. For a procedural source or effect, use a client component and keep the generator and effect references stable between renders. Changing `src`, `poster`, `loop`, `autoplay`, `effect` or `onError` remounts playback. Pass a ref of type `AsciiControls` for playback controls. React handles cleanup.

## HTML

Import `asciility/element` once from your app's JS entry. Alternatively, copy `node_modules/asciility/dist/ascii-player.js` into your public folder and load it directly, without a bundler:

```html
<script src="/ascii-player.js" defer></script>
<ascii-player src="/drift.json" autoplay loop label="Jellyfish"></ascii-player>
```

The element uses boolean HTML attributes (`autoplay` and `loop` default to off). It supports `color`, `label`, and the same playback methods. Removing it cleans up automatically. Listen for `error` and read `event.detail` for loading errors.

## API

`createAscii(selectorOrElement, options)` appends a surface without replacing its siblings. JavaScript and React autoplay by default, pause offscreen and in hidden tabs, and respect reduced motion. Omit `label` for decorative artwork.

| Option             | Meaning                                                                                                        |
| ------------------ | -------------------------------------------------------------------------------------------------------------- |
| `src`              | JSON URL, clip object, legacy string array, or generator. Required.                                            |
| `poster`           | `{ width, height, text }` still; use `getPoster(clip)` to extract one.                                         |
| `autoplay`, `loop` | Set `autoplay: false` to start on the poster. `loop` overrides the clip setting.                               |
| `color`, `label`   | CSS color and accessible description. Text inherits color by default.                                          |
| `effect`           | `(text, { width, height, timeMs, pointer }) => string`. Pointer coordinates are in character cells, or `null`. |
| `onError`          | Callback for URL loading and parsing errors. The poster stays visible.                                         |

`pause()` freezes playback. `play()` resumes, restarts a finished clip or retries a failed URL. `seek(ms)` uses elapsed milliseconds, wrapping loops and clamping one-shots. Explicit controls can override reduced motion. `destroy()` cancels work and removes the vanilla JS surface.

## Convert once, embed anywhere

For an authoring app, also install `npm install asciify-engine@5.1.36`. The converter uses the MIT-licensed [asciify-engine](https://github.com/ayangabryl/asciify-engine) shape matcher. Neither the dependency nor the original video is needed on the playback site.

```js
import { convertMedia } from 'asciility/convert';

// In a browser file input's change handler:
const clip = await convertMedia(file, { columns: 112, fps: 18, mode: 'shape' });
const json = JSON.stringify(clip);
```

Video support depends on browser codecs; H.264 MP4 and WebM are good starting points. GIF decoding needs `ImageDecoder` (use current Chrome or Edge) and uses the original delays rather than `fps`. Conversion runs locally and discards audio. Use up to 12 seconds, 240 frames, 100 MiB, 240 columns and 60 video samples per second. Longer clips fail rather than being silently cut. Options also include `mode: 'tone'`, `posterFrame`, `signal` and `onProgress(completed, total)`.

### Data contract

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

`parseClip(value)` validates and normalizes JSON. Unversioned editor objects and arrays of strings still work. Omit dimensions to infer the largest grid. Only `frames` is required. Defaults: 10 fps, loop on, poster index 0. Per-frame `durationMs` wins over `fps`. Use single-cell monospace glyphs and newline-delimited rows. Text is never inserted as HTML.

A custom generator is a plain object: `{width, height, fps, durationMs, render(timeMs)}`. Return a string that fits the same grid at every timestamp. Keep rendering deterministic so seeking and server posters agree.

## Develop

Use Node 22.15+ and npm. From this checkout:

```sh
npm ci
npx playwright install chromium
npm test
npm run playground  # open playground/index.html directly
npm pack            # build the installable tarball
```

The offline playground uses the public imports and includes the original Drift jellyfish loop. Its embedded clip and converter are not part of the player or npm archive.
