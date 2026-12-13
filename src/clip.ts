export interface Grid {
  width: number;
  height: number;
}
export interface Poster extends Grid {
  text: string;
}
export interface Frame {
  text: string;
  durationMs?: number;
}
export interface Clip extends Grid {
  version: 1;
  frames: readonly Frame[];
  fps: number;
  loop: boolean;
  posterFrame: number;
}
export type ClipInput =
  | readonly (Frame | string)[]
  | {
      version?: number;
      width?: number;
      height?: number;
      frames: readonly (Frame | string)[];
      fps?: number;
      loop?: boolean;
      posterFrame?: number;
    };
export interface Generator extends Grid {
  /** A pure function of elapsed milliseconds, returning rows separated by newlines. */
  render: (timeMs: number) => string;
  durationMs: number;
  fps?: number;
}

const record = (v: unknown): v is Record<string, unknown> => v !== null && typeof v === 'object';
function positive(v: unknown, name: string) {
  if (typeof v !== 'number' || !(v > 0) || !Number.isFinite(v))
    throw new TypeError(`${name} must be positive`);
  return v;
}
export function dimension(v: unknown, name: string): number {
  if (!Number.isSafeInteger(v)) throw new TypeError(`${name} must be an integer`);
  return positive(v, name);
}

/** Accept both the original portfolio's array of strings and structured editor exports. */
export function parseClip(value: unknown): Clip {
  const raw: Record<string, unknown> = Array.isArray(value)
    ? { frames: value }
    : record(value)
      ? value
      : {};
  if (raw.version !== undefined && raw.version !== 1)
    throw new Error('Unsupported ASCII clip version');
  if (!Array.isArray(raw.frames) || !raw.frames.length)
    throw new Error('Expected at least one frame');
  if (raw.loop !== undefined && typeof raw.loop !== 'boolean')
    throw new TypeError('loop must be boolean');
  let w = 1,
    h = 1;
  const frames = raw.frames.map((entry: unknown, i): Frame => {
    const obj = typeof entry === 'string' ? { text: entry } : entry;
    if (!record(obj) || typeof obj.text !== 'string') throw new TypeError(`Invalid frame ${i}`);
    const text = obj.text.replace(/\r\n?/g, '\n');
    const lines = text.split('\n');
    h = Math.max(h, lines.length);
    for (const line of lines)
      w = Math.max(w, /[\u{10000}-\u{10ffff}]/u.test(line) ? Array.from(line).length : line.length);
    return obj.durationMs === undefined
      ? { text }
      : { text, durationMs: positive(obj.durationMs, `frames[${i}].durationMs`) };
  });
  const width = raw.width === undefined ? w : dimension(raw.width, 'width');
  const height = raw.height === undefined ? h : dimension(raw.height, 'height');
  if (w > width || h > height) throw new Error('A frame exceeds the declared grid');
  const posterFrame = raw.posterFrame === undefined ? 0 : raw.posterFrame;
  if (typeof posterFrame !== 'number' || !Number.isInteger(posterFrame) || !frames[posterFrame])
    throw new Error('Invalid posterFrame');
  return {
    version: 1,
    width,
    height,
    frames,
    posterFrame,
    fps: raw.fps === undefined ? 10 : positive(raw.fps, 'fps'),
    loop: raw.loop ?? true,
  };
}

export function getPoster(input: ClipInput | Generator): Poster {
  if ('render' in input) return { width: input.width, height: input.height, text: input.render(0) };
  const { width, height, frames, posterFrame } = parseClip(input);
  return { width, height, text: frames[posterFrame]!.text };
}

interface Sample {
  text: string;
  next: number | null;
}
export interface Timeline extends Grid {
  poster: string;
  loop: boolean;
  duration: number;
  sample: (ms: number) => Sample;
}

/** Frame edges are absolute so late timers don't permanently slow the loop. */
export function timeline(input: ClipInput | Generator, loop?: boolean): Timeline {
  if ('render' in input) {
    const duration = positive(input.durationMs, 'durationMs');
    const step = 1000 / positive(input.fps ?? 24, 'fps');
    return {
      width: dimension(input.width, 'width'),
      height: dimension(input.height, 'height'),
      poster: input.render(0),
      duration,
      loop: loop ?? true,
      sample(ms) {
        return { text: input.render(ms), next: Math.min(duration - ms, step) };
      },
    };
  }
  const clip = parseClip(input);
  const { width, height, frames, posterFrame, fps } = clip;
  let duration = 0;
  const ends = frames.map((f) => (duration += f.durationMs ?? 1000 / fps));
  if (!Number.isFinite(duration)) throw new RangeError('Invalid clip duration');
  return {
    width,
    height,
    poster: frames[posterFrame]!.text,
    duration,
    loop: loop ?? clip.loop,
    sample(ms) {
      let lo = 0,
        hi = ends.length - 1;
      while (lo < hi) {
        const mid = Math.floor((lo + hi) / 2);
        if (ms < ends[mid]!) hi = mid;
        else lo = mid + 1;
      }
      return { text: frames[lo]!.text, next: frames.length === 1 ? null : ends[lo]! - ms };
    },
  };
}
