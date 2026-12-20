/**
 * What an SVG asks for that the drawing engine (librsvg) does not do, or does its own way. The file
 * comes out all the same, with a hole or another font in it, so the person has to be told.
 */
const TRAPS: readonly { pattern: RegExp; warning: string }[] = [
  {
    pattern: /<image\b[^<>]*?\shref\s*=\s*["'](?!\s*data:)/i,
    warning: 'it shows an image from another file, which is left out: embed it as a data: URL',
  },
  {
    pattern: /<image\b[^<>]*?\sxlink:href\s*=\s*["'](?!\s*data:)/i,
    warning: 'it shows an image from another file, which is left out: embed it as a data: URL',
  },
  { pattern: /<foreignObject\b/i, warning: 'it holds HTML in <foreignObject>, which is left out: draw that part as SVG' },
  {
    pattern: /<text\b/i,
    warning: 'it has live text, drawn with the fonts of this computer: compare it with the browser, or turn the text into paths',
  },
];

/** Warnings for one SVG, each once. Empty when nothing in it draws differently. */
export const drawingWarnings = (svg: string): string[] => [
  ...new Set(TRAPS.filter(({ pattern }) => pattern.test(svg)).map(({ warning }) => warning)),
];
