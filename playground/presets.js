import { presets, preset } from 'asciility/presets';
import { toSvg } from 'asciility/lettering';

// The point in each loop that shows its shape best.
const moments = { torus: 0.8 };

// Show each animation as a still frame, so the choice is made by eye. One real
// player runs at a time, on the paper above.
function still(id) {
  const source = preset(id, { columns: 34 });
  const rows = source.render(source.durationMs * (moments[id] ?? 0.3)).split('\n');
  // Trim the margins around a figure. Patterns that reach the edges fill the tile.
  const inked = rows.filter((row) => row.trim());
  const left = Math.min(...inked.map((row) => row.search(/\S/)));
  const art = inked.map((row) => row.slice(left).trimEnd());
  const full = !left && Math.max(...art.map((row) => row.length)) > source.width - 2;
  const svg = new DOMParser().parseFromString(
    toSvg({ art, label: '' }),
    'image/svg+xml',
  ).documentElement;
  if (full) {
    svg.setAttribute('preserveAspectRatio', 'xMidYMid slice');
    svg.setAttribute('class', 'full');
  }
  return svg;
}

export function mountPresets(host, onChoose) {
  const inputs = new Map();
  for (const [id, name] of Object.entries(presets)) {
    const tile = document.createElement('label');
    const input = document.createElement('input');
    input.type = 'radio';
    input.name = 'preset';
    input.value = id;
    input.title = name;
    input.onchange = () => onChoose(id);
    const picture = document.createElement('span');
    picture.className = 'still';
    picture.setAttribute('aria-hidden', 'true');
    const caption = document.createElement('span');
    caption.className = 'face-name';
    caption.textContent = name;
    tile.append(input, picture, caption);
    host.append(tile);
    inputs.set(id, input);
  }
  let current = inputs.keys().next().value;
  inputs.get(current).checked = true;
  let drawn = false;
  // Where the row scrolls sideways, keep the selected tile in view. Never scroll
  // the page itself.
  function reveal() {
    const tile = inputs.get(current).parentElement;
    const left = tile.offsetLeft - host.offsetLeft;
    if (left < host.scrollLeft || left + tile.offsetWidth > host.scrollLeft + host.clientWidth)
      host.scrollLeft = left - (host.clientWidth - tile.offsetWidth) / 2;
  }
  new ResizeObserver(reveal).observe(host);
  return {
    get value() {
      return current;
    },
    set value(id) {
      current = id;
      inputs.get(id).checked = true;
    },
    // Draw the stills on the first visit.
    show() {
      if (!drawn)
        for (const [id, input] of inputs) input.nextElementSibling.replaceChildren(still(id));
      drawn = true;
      reveal();
    },
  };
}
