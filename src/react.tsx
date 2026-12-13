'use client';

import {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  type CSSProperties,
} from 'react';
import { getPoster } from './clip.js';
import {
  attach,
  surfaceStyle,
  textStyle,
  type AsciiOptions,
  type AsciiControls,
  type AsciiPlayer,
} from './player.js';

export interface AsciiProps extends AsciiOptions {
  className?: string;
  style?: CSSProperties;
}

/** Renders the still frame on the server. Playback never sets React state. */
export const Ascii = forwardRef<AsciiControls, AsciiProps>(function Ascii(
  { src, poster, label, effect, loop, autoplay, onError, className, style, color },
  ref,
) {
  const stage = useRef<HTMLDivElement>(null);
  const pre = useRef<HTMLPreElement>(null);
  const player = useRef<AsciiPlayer | null>(null);
  const fallback = useMemo(
    () => poster ?? (typeof src === 'string' ? undefined : getPoster(src)),
    [src, poster],
  );
  useImperativeHandle(
    ref,
    () => ({
      play() {
        player.current?.play();
      },
      pause() {
        player.current?.pause();
      },
      seek(ms) {
        player.current?.seek(ms);
      },
    }),
    [],
  );
  useEffect(() => {
    const current = attach(stage.current!, pre.current!, {
      src,
      poster,
      loop,
      effect,
      autoplay,
      onError,
    });
    player.current = current;
    return () => {
      current.destroy();
      player.current = null;
    };
  }, [src, poster, effect, loop, autoplay, onError]);
  return (
    <div
      className={className}
      style={{ ...surfaceStyle(fallback), color, ...style }}
      ref={stage}
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
    >
      <pre ref={pre} style={textStyle(fallback)}>
        {fallback?.text}
      </pre>
    </div>
  );
});
