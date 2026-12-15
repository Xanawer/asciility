import { mountScene } from 'asciility/embed';
// The sheet and its registration marks are editor furniture, never part of an export.
const sheet = document.getElementById('canvas');
const ruler = document.getElementById('ruler');
const picture = document.getElementById('picture');
const themeButton = document.getElementById('theme');
const system = matchMedia('(prefers-color-scheme: dark)');
const key = 'asciility.theme';
function setTheme(theme) {
  document.documentElement.dataset.theme = theme;
  themeButton.setAttribute('aria-pressed', String(theme === 'dark'));
}
setTheme(document.documentElement.dataset.theme);
themeButton.onclick = () => {
  const next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
  setTheme(next);
  system.onchange = null;
  try {
    localStorage.setItem(key, next);
  } catch {
    /* Private or sandboxed window. */
  }
};
if (!document.documentElement.hasAttribute('data-override'))
  system.onchange = () => setTheme(system.matches ? 'dark' : 'light');

// Proof on white unless it falls below 4.5:1. Only let the sheet follow the
// workspace if either stock is legible. Keep the export theme-independent.
export function proofStock(ink) {
  const [r, g, b] = ink
    .slice(1)
    .match(/../g)
    .map((pair) => {
      const channel = parseInt(pair, 16) / 255;
      return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
    });
  const lightness = r * 0.2126 + g * 0.7152 + b * 0.0722;
  const white = 1.05 / (lightness + 0.05);
  const black = (lightness + 0.05) / 0.05;
  const stock = white >= 4.5 ? 'white' : 'black';
  sheet.dataset.stock = Math.min(white, black) >= 4.5 ? 'auto' : stock;
  sheet.style.setProperty('--ink', ink);
  return stock;
}

// Use the same renderer and options as a downloaded HTML file, independent of
// the editor theme. Destroy the preview on close, leaving the proof untouched.
const dialog = document.getElementById('output-preview');
let preview;
export function previewHtml(options) {
  preview = mountScene(document.getElementById('output-stage'), options);
  dialog.showModal();
}
document.getElementById('output-close').onclick = () => dialog.close();
dialog.onclose = () => {
  preview?.destroy();
  preview = null;
};

let grid;
const zoom = document.getElementById('zoom');
function inspect(enabled) {
  picture.classList.toggle('full-size', enabled);
  zoom.setAttribute('aria-pressed', String(enabled));
  zoom.textContent = enabled ? 'Fit' : 'Full size';
  ruler.hidden = enabled || !grid;
  if (enabled) {
    picture.tabIndex = 0;
    picture.setAttribute('aria-label', 'Full-size wordmark. Scroll to inspect the lettering.');
    picture.setAttribute('role', 'region');
    picture.style.setProperty('--actual-width', `${grid.columns * 6}px`);
    picture.style.setProperty('--actual-height', `${grid.lines * 11}px`);
    picture.focus({ preventScroll: true });
  } else {
    picture.removeAttribute('aria-label');
    picture.removeAttribute('role');
    picture.removeAttribute('tabindex');
    picture.scrollLeft = picture.scrollTop = 0;
  }
}
zoom.onclick = () => inspect(!picture.classList.contains('full-size'));
picture.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && picture.classList.contains('full-size')) {
    event.stopPropagation();
    inspect(false);
    zoom.focus();
  }
});
function measure() {
  if (!grid) return;
  const { columns, lines } = grid;
  const box = picture.getBoundingClientRect();
  // The SVG has a 6 × 11 cell; a video has a fitted <pre> with different metrics.
  const width =
    picture.querySelector('pre')?.getBoundingClientRect().width ??
    Math.min(box.width, (box.height * (columns * 6)) / (lines * 11));
  ruler.style.width = `${width}px`;
  const pitch = width / columns;
  zoom.hidden = !picture.querySelector('svg') || pitch >= 6;
  if (zoom.hidden && picture.classList.contains('full-size')) inspect(false);
  const stride = [1, 2, 5, 10, 20, 50, 100].find((n) => pitch * n >= 4) ?? 100;
  const step = stride * (pitch * stride >= 10 ? 5 : 10);
  const ticks = document.createDocumentFragment();
  for (let i = 0; i <= columns; i += stride) {
    const tick = document.createElement('i');
    tick.style.left = `${(i / columns) * 100}%`;
    if (i % step === 0) {
      const label = document.createElement('span');
      label.textContent = i;
      tick.append(label);
    } else if (i % (stride * 5) === 0) tick.className = 'middle';
    ticks.append(tick);
  }
  ruler.replaceChildren(ticks);
}
const observer = new ResizeObserver(measure);
observer.observe(picture);
export function setGrid(columns, lines) {
  grid = columns ? { columns, lines } : null;
  zoom.hidden = true;
  inspect(false);
  if (grid) measure();
}
