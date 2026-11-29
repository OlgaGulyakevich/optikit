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

/** The first line of every fonts.css optikit writes: how a later run knows the file is its own. */
export const FONTS_CSS_HEADER = '/* optikit font: @font-face rules for the fonts in this folder */';

/** One rule as `fontFaceCss` writes it, and its `src` url as written (quoted and escaped). */
const RULE = /@font-face \{\n[\s\S]*?\n\}\n/g;
const SRC = /^ {2}src: url\((".*")\) format\("woff2"\);$/m;

/**
 * The fonts.css after a run. Fonts often arrive one at a time, so the rules of earlier runs stay,
 * a font written again gets its rule replaced, and new fonts are added. Sorted by url, so a re-run
 * gives a clean diff.
 *
 * @param existing - the file as it is on disk, or undefined when there is none
 * @throws Error when `existing` was not written by optikit, so a hand-written fonts.css survives
 */
export const mergeFontCss = (existing: string | undefined, faces: readonly FontFace[], path: string): string => {
  const rules = new Map<string, string>();
  if (existing !== undefined) {
    if (!existing.startsWith(FONTS_CSS_HEADER)) {
      throw new Error(`${path} was not written by optikit, so it was left alone. Move it, or pick another --out.`);
    }
    for (const [rule] of existing.matchAll(RULE)) {
      const url = SRC.exec(rule)?.[1];
      if (url !== undefined) rules.set(url, rule);
    }
  }
  for (const face of faces) rules.set(quote(face.url), fontFaceCss([face]));
  const sorted = [...rules].sort(([a], [b]) => (a < b ? -1 : 1)).map(([, rule]) => rule);
  return `${FONTS_CSS_HEADER}\n${sorted.join('\n')}`;
};
