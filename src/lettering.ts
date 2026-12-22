import { glyphs } from './fonts.js';

/** Built-in names for the lightweight path. Import additional faces from asciility/fonts/<id>. */
export const fonts = ['big-money', 'standard', 'small'] as const;
export type FontName = (typeof fonts)[number];

export interface Typeface {
  readonly id: string;
  readonly name: string;
  readonly style: string;
  readonly rightToLeft?: boolean;
  readonly glyphs: readonly (readonly string[])[];
}
export type Font = FontName | Typeface;

/** Generate a printable, single-line ASCII banner with full-width FIGlet glyphs. */
export function renderText(text: string, font: Font = 'big-money'): string {
  if (typeof font === 'string' && !fonts.includes(font))
    throw new RangeError(
      `Choose a font: ${fonts.join(', ')}, or import a face from asciility/fonts/<id>.`,
    );
  if (typeof text !== 'string' || /[^ -~]/.test(text))
    throw new TypeError('Use one line of printable ASCII text.');
  if (text.length > 256) throw new RangeError('Use up to 256 characters.');
  const face = typeof font === 'string' ? glyphs[font] : font.glyphs;
  const letters = Array.from(text, (c) => face[c.charCodeAt(0) - 32]!);
  if (typeof font !== 'string' && font.rightToLeft) letters.reverse();
  return face[0]!
    .map((_, row) =>
      letters
        .map((g) => g[row])
        .join('')
        .trimEnd(),
    )
    .join('\n')
    .trimEnd();
}

export type Lettering = (
  | { text: string; font?: Font; art?: never }
  | { art: string | readonly string[]; text?: never; font?: never }
) & { label?: string };

// Shared by React, the playground and the Node CLI. Dimensions are known before paint.
export function layout(options: Lettering) {
  const { art, text, font } = options;
  const source =
    text !== undefined ? renderText(text, font) : typeof art === 'string' ? art : art.join('\n');
  const rows = source
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .map((line, i) => {
      const value = line.replace(/\t/g, '    ').trimEnd();
      return { value, width: Array.from(value).length * 6, y: i * 11 + 8.5 };
    });
  const width = rows.reduce((max, row) => Math.max(max, row.width), 0);
  const height = rows.length * 11;
  return { rows, width, height, viewBox: `0 0 ${width} ${height}`, label: options.label ?? text };
}

const escapeXml = (value: string) =>
  value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');

// XML forbids these even when escaped, so an SVG containing one would not open.
const notXml = /[\0-\x08\v\f\x0e-\x1f\p{Cs}\uFFFE\uFFFF]/u;

/** Standalone SVG for an image file or inline HTML. No script or external font. */
export function toSvg(options: Lettering & { color?: string }): string {
  const { rows, width, height, viewBox, label } = layout(options);
  if (!width) throw new TypeError('Enter some text or artwork.');
  if (notXml.test(label ?? '') || rows.some((row) => notXml.test(row.value)))
    throw new TypeError('Remove control characters, such as terminal color codes, from the artwork.');
  const color = options.color ?? 'currentColor';
  if (!/^(?:[a-z]+|#(?:[a-f\d]{3,4}|[a-f\d]{6}|[a-f\d]{8}))$/i.test(color))
    throw new TypeError('Use a named color or hex code.');
  const aria = label ? `role="img" aria-label="${escapeXml(label)}"` : 'aria-hidden="true"';
  const body = rows
    .filter((row) => row.width)
    .map(
      (row) =>
        `<text x="0" y="${row.y}" textLength="${row.width}" lengthAdjust="spacingAndGlyphs" xml:space="preserve" style="white-space:pre">${escapeXml(row.value)}</text>`,
    )
    .join('\n');
  return `<svg xmlns="http://www.w3.org/2000/svg" ${aria} viewBox="${viewBox}" width="${width}" height="${height}" style="display:block;max-width:100%;height:auto;color:${color}"><g fill="currentColor" style="font:bold 10px ui-monospace,Menlo,Consolas,monospace;font-variant-ligatures:none;font-kerning:none;letter-spacing:0;word-spacing:0;text-transform:none;text-anchor:start;direction:ltr;writing-mode:horizontal-tb">${body}</g></svg>`;
}
