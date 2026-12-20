/**
 * What an SVG asks for that the drawing engine (librsvg) does not do, or does its own way. The file
 * comes out all the same, with a hole or another font in it, so the person has to be told.
 */
const TRAPS: readonly { pattern: RegExp; warning: string }[] = [
  {
    // Any address that is neither inside this file (#id) nor carried in it (data:), in an attribute or in CSS.
    pattern:
      /<(?:image|use|feImage)\b[^<>]*?\s(?:xlink:)?href\s*=\s*["'](?!\s*(?:data:|#))|url\((?!\s*(?:(?:["']|&quot;|&apos;|&#3[49];)\s*)?(?:data:|#))|@import\b/i,
    warning: 'it refers to another file (an image, a symbol, a style), which is left out: put it inside the SVG',
  },
  { pattern: /<foreignObject\b/i, warning: 'it holds HTML in <foreignObject>, which is left out: draw that part as SVG' },
  {
    pattern: /<text\b/i,
    warning: 'it has live text, drawn with the fonts of this computer: compare it with the browser, or turn the text into paths',
  },
];

/** Warnings for one SVG. Empty when nothing in it draws differently. */
export const drawingWarnings = (svg: string): string[] =>
  TRAPS.filter(({ pattern }) => pattern.test(svg)).map(({ warning }) => warning);
