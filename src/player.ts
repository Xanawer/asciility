import {
  timeline,
  type Timeline,
  type Grid,
  type Generator,
  type ClipInput,
  type Poster,
} from './clip.js';

export interface EffectContext extends Grid {
  timeMs: number;
  pointer: { x: number; y: number } | null;
}
export type Effect = (text: string, context: EffectContext) => string;
export interface AsciiOptions {
  src: string | ClipInput | Generator;
  /** A supplied poster avoids fetching the full clip when motion is reduced. */
  poster?: Poster;
  autoplay?: boolean;
  loop?: boolean;
  color?: string;
  /** Omit for decorative animations. */
  label?: string;
  effect?: Effect;
  onError?: (error: Error) => void;
  /** Called when playback of a non-looping animation reaches its end. */
  onEnd?: () => void;
}
export interface AsciiControls {
  play(): void;
  pause(): void;
  /** Seek in milliseconds. A paused player stays paused. */
  seek(timeMs: number): void;
}
export interface AsciiPlayer extends AsciiControls {
  destroy(): void;
}

// Share the server and client layout. Each glyph is ~0.60 em wide and 0.90 em tall.
export function surfaceStyle(grid?: Grid) {
  return {
    display: 'grid',
    placeItems: 'center',
    width: '100%',
    height: '100%',
    overflow: 'hidden',
    containerType: 'size',
    aspectRatio: grid ? `${grid.width * 2} / ${grid.height * 3}` : '4 / 3',
  } as const;
}
export function textStyle(grid?: Grid) {
  const w = grid?.width ?? 1,
    h = grid?.height ?? 1;
  return {
    margin: 0,
    fontFamily: 'ui-monospace, Menlo, Consolas, monospace',
    lineHeight: '0.9',
    textAlign: 'left',
    direction: 'ltr',
    wordSpacing: '0',
    letterSpacing: '0',
    fontVariantLigatures: 'none',
    whiteSpace: 'pre',
    textTransform: 'none',
    width: `${w}ch`,
    height: `${h * 0.9}em`,
    fontSize: `min(${100 / (w * 0.61)}cqw, ${100 / (h * 0.9)}cqh)`,
  } as const;
}

/** Name the surface for assistive technology, or hide it when decorative. */
export function setLabel(stage: HTMLElement, label?: string | null) {
  if (label) {
    stage.setAttribute('role', 'img');
    stage.setAttribute('aria-label', label);
    stage.removeAttribute('aria-hidden');
  } else {
    stage.removeAttribute('role');
    stage.removeAttribute('aria-label');
    stage.setAttribute('aria-hidden', 'true');
  }
}

export function attach(
  stage: HTMLElement,
  pre: HTMLPreElement,
  options: AsciiOptions,
): AsciiPlayer {
  const { src, poster, effect } = options;
  const media = window.matchMedia('(prefers-reduced-motion: reduce)');
  const life = new AbortController();
  const { signal } = life;
  let track = typeof src === 'string' ? undefined : timeline(src, options.loop);
  let loading = false,
    failed = false,
    visible = typeof IntersectionObserver === 'undefined';
  let wanted = options.autoplay ?? true,
    explicit = false,
    started: number | undefined,
    offset = 0;
  let still = true,
    ended = false;
  let timer: number | undefined;
  let pointer: EffectContext['pointer'] = null;
  const setGrid = (grid: Grid) => {
    stage.style.aspectRatio = surfaceStyle(grid).aspectRatio;
    Object.assign(pre.style, textStyle(grid));
  };
  let lastText = pre.textContent ?? '';
  function paint(text: string) {
    if (lastText === text) return;
    lastText = text;
    if (pre.childNodes.length === 1 && pre.firstChild?.nodeType === 3)
      pre.firstChild.nodeValue = text;
    else pre.textContent = text;
  }
  function showPoster() {
    if (poster) {
      setGrid(poster);
      paint(poster.text);
    } else if (track) {
      setGrid(track);
      paint(track.poster);
    }
  }
  if (!poster && !track) {
    paint('');
    stage.style.aspectRatio = surfaceStyle().aspectRatio;
  }
  showPoster();

  async function load(url: string) {
    loading = true;
    try {
      const res = await fetch(url, { signal });
      if (!res.ok) throw new Error(`ASCII clip: HTTP ${res.status} (${url})`);
      const data = await res.json();
      if (signal.aborted) return;
      track = timeline(data, options.loop);
      if (still) showPoster();
      sync();
    } catch (err) {
      if (signal.aborted) return;
      failed = true;
      (options.onError ?? console.error)(err instanceof Error ? err : new Error(String(err)));
    } finally {
      loading = false;
    }
  }
  function elapsed() {
    return offset + (started === undefined ? 0 : performance.now() - started);
  }
  function freeze() {
    clearTimeout(timer);
    offset = elapsed();
    started = undefined;
  }
  function draw(t: Timeline) {
    const time = elapsed();
    const ms = t.loop ? time % t.duration : Math.min(time, t.duration);
    const { text, next } = t.sample(ms);
    paint(effect ? effect(text, { width: t.width, height: t.height, timeMs: ms, pointer }) : text);
    // A single frame never changes, but a one-shot still has to end.
    const wait = next ?? (t.loop ? null : t.duration - ms);
    if (!t.loop && time >= t.duration) {
      const finished = started !== undefined;
      freeze();
      ended = true;
      wanted = false;
      if (finished) options.onEnd?.();
    } else if (started !== undefined && wait !== null) {
      timer = window.setTimeout(() => draw(t), Math.min(2147483647, Math.max(1, Math.ceil(wait))));
    }
  }
  function sync() {
    freeze();
    if (signal.aborted) return;
    const reduced = media.matches && !explicit;
    if (reduced && !still) {
      still = true;
      showPoster();
    }
    if (!visible || document.hidden) return;
    const play = wanted && !reduced;
    if (!track) {
      if (typeof src === 'string' && !loading && !failed && (play || !poster || !still))
        void load(src);
      return;
    }
    if (!play && still) return;
    still = false;
    setGrid(track);
    if (play) started = performance.now();
    draw(track);
  }
  const observer = visible
    ? null
    : new IntersectionObserver((entries) => {
        visible = entries[entries.length - 1]!.isIntersecting;
        sync();
      });
  observer?.observe(stage);
  media.addEventListener(
    'change',
    () => {
      explicit = false;
      sync();
    },
    { signal },
  );
  document.addEventListener('visibilitychange', sync, { signal });
  if (effect) {
    let pending = 0;
    const refresh = () => {
      if (pending) return;
      pending = requestAnimationFrame(() => {
        pending = 0;
        if (started !== undefined && track) {
          clearTimeout(timer);
          draw(track);
        }
      });
    };
    signal.addEventListener('abort', () => cancelAnimationFrame(pending), { once: true });
    stage.addEventListener(
      'pointermove',
      (e) => {
        if (!track || started === undefined) return;
        const rect = pre.getBoundingClientRect();
        if (!rect.width || !rect.height) return;
        pointer = {
          x: ((e.clientX - rect.x) * track.width) / rect.width,
          y: ((e.clientY - rect.y) * track.height) / rect.height,
        };
        refresh();
      },
      { signal },
    );
    stage.addEventListener(
      'pointerleave',
      () => {
        pointer = null;
        refresh();
      },
      { signal },
    );
  }
  sync();
  return {
    play() {
      if (ended) {
        offset = 0;
        ended = false;
      }
      wanted = explicit = true;
      failed = false;
      sync();
    },
    pause() {
      wanted = false;
      sync();
    },
    seek(ms) {
      if (!Number.isFinite(ms) || ms < 0) throw new RangeError('Invalid seek time');
      freeze();
      offset = ms;
      ended = false;
      still = false;
      // Showing the requested frame must not start motion the visitor opted out of.
      if (media.matches && !explicit) wanted = false;
      explicit = true;
      sync();
    },
    destroy() {
      freeze();
      life.abort();
      observer?.disconnect();
    },
  };
}

/** Append one responsive text surface. destroy() leaves siblings alone. */
export function createAscii(target: string | HTMLElement, options: AsciiOptions): AsciiPlayer {
  const el = typeof target === 'string' ? document.querySelector<HTMLElement>(target) : target;
  if (!el) throw new Error(`ASCII target not found: ${target}`);
  const stage = document.createElement('div');
  const pre = document.createElement('pre');
  Object.assign(stage.style, surfaceStyle(options.poster));
  if (options.color) stage.style.color = options.color;
  setLabel(stage, options.label);
  stage.append(pre);
  const player = attach(stage, pre, options);
  el.append(stage);
  return {
    ...player,
    destroy() {
      player.destroy();
      stage.remove();
    },
  };
}
