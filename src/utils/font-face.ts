/** One `@font-face` rule's facts. */
export type FontFace = {
  family: string;
  weight: number | [number, number];
  italic: boolean;
  /** Path of the woff2 relative to the CSS file, with forward slashes. */
  url: string;
  unicodeRange?: string;
};

/**
 * A CSS string. Quote and backslash are escaped; a control character becomes a hex escape
 * (`\a ` for a newline), because a raw newline ends a CSS string and lets the rest become rules.
 */
// eslint-disable-next-line no-control-regex -- matching control characters is the point
const UNSAFE_IN_STRING = /[\\"\u0000-\u001f\u007f-\u009f]/g;
const quote = (text: string): string =>
  `"${text.replace(UNSAFE_IN_STRING, (ch) => (ch === '\\' || ch === '"' ? `\\${ch}` : `\\${ch.charCodeAt(0).toString(16)} `))}"`;

/**
 * `@font-face` rules for the fonts written. `font-display: swap` shows the fallback text at once
 * and swaps the font in when it arrives, instead of hiding the text while it loads.
 */
export const fontFaceCss = (faces: readonly FontFace[]): string =>
  faces
    .map((face) =>
      [
        '@font-face {',
        `  font-family: ${quote(face.family)};`,
        `  src: url(${quote(face.url)}) format("woff2");`,
        `  font-weight: ${Array.isArray(face.weight) ? face.weight.join(' ') : String(face.weight)};`,
        `  font-style: ${face.italic ? 'italic' : 'normal'};`,
        '  font-display: swap;',
        ...(face.unicodeRange ? [`  unicode-range: ${face.unicodeRange};`] : []),
        '}',
        '',
      ].join('\n'),
    )
    .join('\n');
