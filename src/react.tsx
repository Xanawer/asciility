'use client';

import {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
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

import { controlStyle, sceneLabel, sceneSource, sceneStyle, type Scene } from './embed.js';
import { repel } from './effects.js';
import type { PresetName } from './presets.js';

export interface AsciiProps extends AsciiOptions {
  className?: string;
  style?: CSSProperties;
}

/** Renders the still frame on the server. Playback never sets React state. */
export const Ascii = forwardRef<AsciiControls, AsciiProps>(function Ascii(
  { src, poster, label, effect, loop, autoplay, onError, onEnd, className, style, color },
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
      onEnd,
    });
    player.current = current;
    return () => {
      current.destroy();
      player.current = null;
    };
  }, [src, poster, effect, loop, autoplay, onError, onEnd]);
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

export { AsciiText, type AsciiTextProps } from './text.js';

const scatter = repel();

/** Complete embed with a server poster, pause control and motion preferences. */
export function AsciiScene(props: Scene) {
  const { clip, preset, columns, interactive } = props;
  const src = useMemo(
    () => clip ?? sceneSource({ preset: preset!, columns }),
    [clip, preset, columns],
  );
  const ref = useRef<AsciiControls>(null);
  const [playing, setPlaying] = useState(false);
  const onEnd = useCallback(() => setPlaying(false), []);
  useEffect(() => {
    const media = matchMedia('(prefers-reduced-motion: reduce)');
    const sync = () => setPlaying(!media.matches);
    sync();
    media.addEventListener('change', sync);
    return () => media.removeEventListener('change', sync);
  }, []);
  useEffect(() => {
    if (playing) ref.current?.play();
    else ref.current?.pause();
  }, [playing, src, interactive]);
  return (
    <div style={sceneStyle(props)}>
      <Ascii
        ref={ref}
        src={src}
        effect={interactive ? scatter : undefined}
        autoplay={false}
        onEnd={onEnd}
        label={sceneLabel(props)}
      />
      <button type="button" style={controlStyle} onClick={() => setPlaying((p) => !p)}>
        {playing ? 'Pause animation' : 'Play animation'}
      </button>
    </div>
  );
}
export function AsciiTorus(props: Omit<Extract<Scene, { preset: PresetName }>, 'preset'>) {
  return <AsciiScene {...props} preset="torus" />;
}
