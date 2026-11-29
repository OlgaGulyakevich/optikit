import { describe, expect, it } from 'vitest';
import { FONTS_CSS_HEADER, fontFaceCss, mergeFontCss } from './font-face.js';

describe('fontFaceCss', () => {
  it('writes one rule per font, with the woff2 path relative to the CSS file', () => {
    expect(fontFaceCss([{ family: 'Brand Sans', weight: 700, italic: true, url: 'brand/brand-bold-italic.woff2' }])).toBe(
      [
        '@font-face {',
        '  font-family: "Brand Sans";',
        '  src: url("brand/brand-bold-italic.woff2") format("woff2");',
        '  font-weight: 700;',
        '  font-style: italic;',
        '  font-display: swap;',
        '}',
        '',
      ].join('\n'),
    );
  });

  it('gives a variable font its weight range and adds unicode-range for a subset', () => {
    const css = fontFaceCss([
      { family: 'Flex', weight: [100, 900], italic: false, url: 'flex.woff2', unicodeRange: 'U+0400-045F' },
    ]);
    expect(css).toContain('  font-weight: 100 900;\n');
    expect(css).toContain('  font-style: normal;\n');
    expect(css).toContain('  unicode-range: U+0400-045F;\n');
  });

  it('escapes a newline or another control character, so a family name cannot end the CSS string', () => {
    const css = fontFaceCss([{ family: 'A\n}body{color:red', weight: 400, italic: false, url: 'a.woff2' }]);
    expect(css).toContain('font-family: "A\\a }body{color:red";');
    expect(css.split('\n').filter((line) => line.includes('body{'))).toHaveLength(1);
  });

  it('escapes a quote or a backslash in the family name', () => {
    expect(fontFaceCss([{ family: 'A "B" \\C', weight: 400, italic: false, url: 'a.woff2' }])).toContain(
      'font-family: "A \\"B\\" \\\\C";',
    );
  });
});

// Fonts arrive one at a time: Regular now, Bold next week (code review of 0.12.0, finding 8). A
// second run used to overwrite fonts.css and drop the Regular rule without a word.
describe('mergeFontCss', () => {
  const regular = { family: 'Inter', weight: 400, italic: false, url: 'Inter-Regular.woff2' };
  const bold = { family: 'Inter', weight: 700, italic: false, url: 'Inter-Bold.woff2' };
  const urls = (css: string) => [...css.matchAll(/url\("([^"]+)"\)/g)].map((match) => match[1]);

  it('starts a new file with the header line', () => {
    expect(mergeFontCss(undefined, [regular], 'fonts.css').startsWith(`${FONTS_CSS_HEADER}\n@font-face {`)).toBe(true);
  });

  it('keeps the rules of an earlier run and adds the new one', () => {
    const first = mergeFontCss(undefined, [regular], 'fonts.css');

    expect(urls(mergeFontCss(first, [bold], 'fonts.css'))).toEqual(['Inter-Bold.woff2', 'Inter-Regular.woff2']);
  });

  it('replaces the rule of a font written again, instead of listing it twice', () => {
    const first = mergeFontCss(undefined, [regular], 'fonts.css');
    const again = mergeFontCss(first, [{ ...regular, unicodeRange: 'U+0000-00FF' }], 'fonts.css');

    expect(urls(again)).toEqual(['Inter-Regular.woff2']);
    expect(again).toContain('unicode-range: U+0000-00FF;');
  });

  it('leaves alone a fonts.css that optikit did not write', () => {
    expect(() => mergeFontCss('@font-face { font-family: Mine; }', [bold], 'public/fonts.css')).toThrow(/left alone/);
  });
});
