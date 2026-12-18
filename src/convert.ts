import { toAsciiGrid, type AsciiGrid } from 'asciify-engine/headless';
import { dimension, parseClip, type Clip, type Frame } from './clip.js';

export interface ConvertOptions {
  columns?: number;
  /** Sampling rate for video only. GIF delays come from the decoder. */
  fps?: number;
  mode?: 'shape' | 'tone';
  posterFrame?: number;
  signal?: AbortSignal;
  onProgress?: (completed: number, total: number) => void;
}
const MAX_FRAMES = 240,
  MAX_MS = 12000;
function checkLimits(count: number, ms: number) {
  if (count > MAX_FRAMES || ms > MAX_MS)
    throw new RangeError('Trim the clip to at most 12 seconds and 240 frames.');
  if (!Number.isFinite(ms) || ms <= 0 || count < 1) throw new Error('No playable frames');
}

/** Convert in the browser, one decoded frame at a time. Nothing is uploaded. */
export async function convertMedia(file: Blob, options: ConvertOptions = {}): Promise<Clip> {
  const { columns = 112, fps = 18, mode = 'shape', signal, posterFrame = 0, onProgress } = options;
  signal?.throwIfAborted();
  if (file.size > 100 * 1024 * 1024) throw new RangeError('File exceeds 100 MiB');
  if (dimension(columns, 'columns') > 240) throw new RangeError('Use at most 240 columns');
  if (dimension(fps, 'fps') > 60) throw new RangeError('Use at most 60 fps');
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('Canvas 2D is unavailable');
  const frames: Frame[] = [];
  let previous: AsciiGrid | null = null;
  let elapsed = 0;
  function append(image: CanvasImageSource, w: number, h: number, delay: number, total: number) {
    signal?.throwIfAborted();
    elapsed += delay;
    checkLimits(total, elapsed);
    if (!w || !h || w * h > 33554432 || Math.max(w / h, h / w) > 8)
      throw new RangeError('Unsupported frame dimensions');
    // Size once to the exact cell/subcell grid toAsciiGrid needs, avoiding excess
    // getImageData readback and triggering the engine's fast tone/shape paths.
    const rows = previous?.rows ?? Math.max(1, Math.round((columns * h) / (w * 1.5)));
    if (!previous) {
      let targetW: number, targetH: number;
      if (mode === 'tone') {
        const factor = w >= columns * 2 && h >= rows * 2 ? 2 : 1;
        targetW = Math.min(w, columns * factor);
        targetH = Math.min(h, rows * factor);
      } else {
        targetW = Math.min(w, columns * 3);
        targetH = Math.min(h, rows * 5);
        const cap = Math.min(1, Math.sqrt(589824 / (targetW * targetH)));
        targetW = Math.round(targetW * cap);
        targetH = Math.round(targetH * cap);
      }
      canvas.width = Math.max(1, targetW);
      canvas.height = Math.max(1, targetH);
      ctx!.imageSmoothingQuality = 'high';
    }
    ctx!.clearRect(0, 0, canvas.width, canvas.height);
    ctx!.drawImage(image, 0, 0, canvas.width, canvas.height);
    const rgba = ctx!.getImageData(0, 0, canvas.width, canvas.height);
    // A fixed tone curve avoids brightness pumping. Prefer the previous glyph on close matches.
    previous = toAsciiGrid(rgba, {
      columns,
      rows,
      cellAspect: 1.5,
      mode,
      levels: 'none',
      contrast: 1.12,
      gamma: 1.16,
      dither: 'ordered',
      previous,
    });
    frames.push({
      text: previous.lines.map((line) => line.trimEnd()).join('\n'),
      durationMs: delay,
    });
    onProgress?.(frames.length, total);
  }
  const gif = file.type === 'image/gif' || ('name' in file && /\.gif$/i.test(String(file.name)));
  if (gif) {
    if (typeof ImageDecoder === 'undefined' || !(await ImageDecoder.isTypeSupported('image/gif')))
      throw new Error('GIF import requires ImageDecoder. Try Chrome or Edge.');
    const decoder = new ImageDecoder({
      data: await file.arrayBuffer(),
      type: 'image/gif',
      preferAnimation: true,
    });
    try {
      // A malformed GIF can reject both promises. Observe both immediately so
      // callers receive one import error, not a separate unhandled rejection.
      await Promise.all([decoder.tracks.ready, decoder.completed]);
      const count = decoder.tracks.selectedTrack?.frameCount ?? 0;
      checkLimits(count, 1);
      for (let i = 0; i < count; i++) {
        signal?.throwIfAborted();
        const { image } = await decoder.decode({ frameIndex: i });
        try {
          append(
            image,
            image.displayWidth,
            image.displayHeight,
            Math.max(1, Math.round((image.duration || 100000) / 1000)),
            count,
          );
        } finally {
          image.close();
        }
        if (i % 5 === 4) await new Promise((resolve) => setTimeout(resolve, 0));
      }
    } finally {
      decoder.close();
    }
  } else {
    const video = document.createElement('video');
    video.muted = video.playsInline = true;
    video.preload = 'auto';
    const url = URL.createObjectURL(file);
    try {
      await wait(
        video,
        'loadeddata',
        () => {
          video.src = url;
        },
        signal,
      );
      const duration = Math.round(video.duration * 1000),
        count = Math.ceil((duration * fps) / 1000);
      checkLimits(count, duration);
      for (let i = 0; i < count; i++) {
        // Round frame boundaries, not each delay, to preserve the full duration.
        const start = Math.round((i * 1000) / fps),
          end = Math.min(duration, Math.round(((i + 1) * 1000) / fps));
        if (start === end) break;
        await wait(
          video,
          'seeked',
          () => {
            video.currentTime = (start + end) / 2000;
          },
          signal,
        );
        append(video, video.videoWidth, video.videoHeight, end - start, count);
      }
    } finally {
      video.removeAttribute('src');
      video.load();
      URL.revokeObjectURL(url);
    }
  }
  signal?.throwIfAborted();
  return parseClip({
    width: columns,
    height: frames[0]!.text.split('\n').length,
    frames,
    fps,
    posterFrame,
  });
}

function wait(
  video: HTMLVideoElement,
  event: 'loadeddata' | 'seeked',
  start: () => void,
  signal?: AbortSignal,
) {
  return new Promise<void>((resolve, reject) => {
    signal?.throwIfAborted();
    const timer = setTimeout(fail, 12000);
    function cleanup() {
      clearTimeout(timer);
      video.removeEventListener(event, ready);
      video.removeEventListener('error', fail);
      signal?.removeEventListener('abort', fail);
    }
    function ready() {
      cleanup();
      resolve();
    }
    function fail() {
      cleanup();
      reject(signal?.reason ?? new Error('Could not decode this video. Try H.264 MP4 or WebM.'));
    }
    video.addEventListener(event, ready);
    video.addEventListener('error', fail);
    signal?.addEventListener('abort', fail);
    try {
      start();
    } catch {
      fail();
    }
  });
}
