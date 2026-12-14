import type { CSSProperties } from 'react';
import { layout, type Lettering } from './lettering.js';

export type AsciiTextProps = Lettering & {
  className?: string;
  color?: string;
  style?: CSSProperties;
};

/** Pass text to generate lettering, or art for an existing drawing. Set label="" to hide decorative text. */
export function AsciiText(props: AsciiTextProps) {
  const { className, style, color } = props;
  const { label, rows, width, height, viewBox } = layout(props);
  if (!width) return null;
  return (
    <svg
      className={className}
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      focusable="false"
      viewBox={viewBox}
      width={width}
      height={height}
      display="block"
      style={{ width: '100%', height: 'auto', color, ...style }}
    >
      <g
        fill="currentColor"
        style={{
          fontFamily: 'ui-monospace, Menlo, Consolas, monospace',
          fontSize: 10,
          fontStyle: 'normal',
          fontWeight: props.text === undefined ? 'inherit' : 'bold',
          writingMode: 'horizontal-tb',
          fontVariantLigatures: 'none',
          fontKerning: 'none',
          letterSpacing: 0,
          wordSpacing: 0,
          textTransform: 'none',
          textAnchor: 'start',
          direction: 'ltr',
        }}
      >
        {rows.map(({ value, width, y }, index) =>
          width ? (
            <text
              key={index}
              xmlSpace="preserve"
              style={{ whiteSpace: 'pre' }}
              x={0}
              y={y}
              textLength={width}
              lengthAdjust="spacingAndGlyphs"
            >
              {value}
            </text>
          ) : null,
        )}
      </g>
    </svg>
  );
}
