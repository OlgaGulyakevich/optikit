import { describe, expect, it } from 'vitest';
import { fontFaceCss } from './font-face.js';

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
