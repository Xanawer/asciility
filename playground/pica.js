import { width, height, resting, printed, sequence } from './pica-frames.js';

// Two fixed text layers keep Pica aligned on either stock. Only replace the
// rows that change, without touching the proof or the user's export source.
function sprite(button) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', `0 0 ${width * 10} ${height * 14}`);
  svg.setAttribute('aria-hidden', 'true');
  const rows = Array.from({ length: 2 }, (_, layer) =>
    Array.from({ length: height }, (_, idx) => {
      const row = document.createElementNS(svg.namespaceURI, 'text');
      row.setAttribute('x', '0');
      row.setAttribute('y', idx * 14 + 11.85);
      row.setAttribute('textLength', width * 10);
      row.setAttribute('lengthAdjust', 'spacingAndGlyphs');
      if (layer) row.setAttribute('class', 'spot');
      svg.append(row);
      return row;
    }),
  );
  button.append(svg);
  return (frame) => {
    const layers = [frame.replace(/[#+]/g, ' '), frame.replace(/[^#+\n]/g, ' ')];
    layers.forEach((layer, i) =>
      layer.split('\n').forEach((line, j) => {
        const value = line.padEnd(width, ' ');
        if (rows[i][j].textContent !== value) rows[i][j].textContent = value;
      }),
    );
  };
}

export function mountPica(button, toggle, motion) {
  const paint = sprite(button);
  const preference = 'asciility.hidePica';
  let timer,
    printing = false;
  function rest() {
    clearTimeout(timer);
    printing = false;
    paint(resting);
  }
  function play(action) {
    if (button.hidden || document.hidden || printing) return;
    clearTimeout(timer);
    printing = action === 'success';
    if (motion.matches) {
      if (!printing) return;
      paint(printed);
      timer = setTimeout(rest, 1350);
      return;
    }
    const frames = sequence(action);
    function step() {
      const frame = frames.shift();
      if (!frame) return rest();
      paint(frame.text);
      timer = setTimeout(step, frame.durationMs);
    }
    step();
  }
  function setHidden(hidden) {
    button.hidden = hidden;
    toggle.textContent = hidden ? 'Show Pica' : 'Hide Pica';
    rest();
    if (!hidden && !motion.matches) timer = setTimeout(() => play('greet'), 500);
  }
  let hidden = false;
  try {
    hidden = localStorage.getItem(preference) === 'true';
  } catch {
    /* Storage is optional. */
  }
  setHidden(hidden);
  toggle.onclick = () => {
    setHidden(!button.hidden);
    try {
      localStorage.setItem(preference, String(button.hidden));
    } catch {
      /* Session only. */
    }
  };
  motion.addEventListener('change', rest);
  document.addEventListener('visibilitychange', rest);
  button.onclick = () => play('success');
  return {
    edit() {
      if (button.hidden || document.hidden || printing || motion.matches) return;
      clearTimeout(timer);
      timer = setTimeout(() => play('type'), 135);
    },
    print() {
      play('success');
    },
  };
}
