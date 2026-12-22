import { createAscii, type AsciiPlayer } from './player.js';
import { preset, presets, type PresetName } from './presets.js';
import { repel } from './effects.js';
import type { ClipInput } from './clip.js';

export type Scene = (
  | { preset: PresetName; columns?: number; clip?: never }
  | { clip: ClipInput; preset?: never; columns?: never }
) & {
  color?: string;
  background?: string;
  interactive?: boolean;
  label?: string;
};

export function sceneSource(scene: Scene) {
  return scene.clip !== undefined ? scene.clip : preset(scene.preset, { columns: scene.columns });
}
export function sceneLabel(scene: Scene) {
  return scene.label ?? (scene.preset ? presets[scene.preset] : 'ASCII animation');
}

export function sceneStyle({ color = '#8aefe0', background = '#13111d' }: Scene) {
  return {
    color,
    backgroundColor: background,
    boxSizing: 'border-box',
    padding: '1rem',
    maxWidth: '32rem',
    marginInline: 'auto',
    textAlign: 'center',
    touchAction: 'pan-y',
  } as const;
}
export const controlStyle = {
  display: 'block',
  margin: '0.75rem auto 0',
  border: '1px solid currentColor',
  borderRadius: '6px',
  cursor: 'pointer',
  font: '600 14px system-ui',
  padding: '12px 18px',
  color: 'inherit',
  background: 'transparent',
};

/** Mount one self-sizing player with a motion-aware keyboard-accessible control. */
export function mountScene(host: HTMLElement, scene: Scene): AsciiPlayer {
  const src = sceneSource(scene);
  const frame = document.createElement('div'),
    stage = document.createElement('div'),
    button = document.createElement('button');
  Object.assign(frame.style, sceneStyle(scene));
  Object.assign(button.style, controlStyle);
  button.type = 'button';
  frame.append(stage, button);
  const player = createAscii(stage, {
    src,
    autoplay: false,
    label: sceneLabel(scene),
    effect: scene.interactive ? repel() : undefined,
    onEnd: () => show(false),
  });
  host.append(frame);
  const media = matchMedia('(prefers-reduced-motion: reduce)');
  let running = false;
  function show(value: boolean) {
    running = value;
    button.textContent = value ? 'Pause animation' : 'Play animation';
  }
  function setPlaying(value: boolean) {
    show(value);
    if (value) player.play();
    else player.pause();
  }
  const sync = () => setPlaying(!media.matches);
  button.onclick = () => setPlaying(!running);
  media.addEventListener('change', sync);
  sync();
  return {
    play: () => setPlaying(true),
    pause: () => setPlaying(false),
    seek: player.seek,
    destroy() {
      media.removeEventListener('change', sync);
      button.onclick = null;
      player.destroy();
      frame.remove();
    },
  };
}
