import { describe, expect, it } from 'vitest';
import { parseViewBox, wrapInTranslate } from './optical-center.js';
import { elementsWithoutSize } from './site-check.js';
import { checkSvgA11y } from './svg-a11y.js';
import { drawingWarnings } from './svg-drawable.js';

// Files come from clients and cloned repositories, and one of them must not hang a build. Each of
// these took from 5 s to 2 min on 20.12.2026 (OLG-254): a pattern started again at every opening
// tag and read to the end of the file each time. Now they take milliseconds, so the limit is far
// above a slow CI machine and far below the old times.
const LIMIT_MS = 2000;
const timed = (run: () => unknown): number => {
  const start = performance.now();
  run();
  return performance.now() - start;
};

describe('a file made to hang the tool', () => {
  const NS = 'xmlns="http://www.w3.org/2000/svg"';

  it('thousands of <svg that never close', () => {
    expect(timed(() => parseViewBox('<svg '.repeat(50_000)))).toBeLessThan(LIMIT_MS);
  });

  it('thousands of empty <title/>', () => {
    const svg = `<svg ${NS} viewBox="0 0 24 24">${'<title/>'.repeat(50_000)}</svg>`;
    expect(timed(() => wrapInTranslate(svg, { x: 1, y: 1 }))).toBeLessThan(LIMIT_MS);
  });

  it('a <title> of many CDATA parts that does not end as one', () => {
    const svg = `<svg ${NS} viewBox="0 0 24 24"><title>${'<![CDATA[a]]>'.repeat(20_000)}<b/></title></svg>`;
    expect(timed(() => wrapInTranslate(svg, { x: 1, y: 1 }))).toBeLessThan(LIMIT_MS);
  });

  it('a CDATA part full of things that look like the start of a <title>', () => {
    const svg = `<svg ${NS} viewBox="0 0 24 24"><title><![CDATA[${'<title><![CDATA['.repeat(20_000)}]]><b/></title></svg>`;
    expect(timed(() => wrapInTranslate(svg, { x: 1, y: 1 }))).toBeLessThan(LIMIT_MS);
  });

  it('thousands of titles with text beside a long path', () => {
    const svg = `<svg ${NS} viewBox="0 0 24 24"><path d="${'M0 0'.repeat(20_000)}"/>${'<title>a</title>'.repeat(20_000)}</svg>`;
    expect(timed(() => wrapInTranslate(svg, { x: 1, y: 1 }))).toBeLessThan(LIMIT_MS);
  });

  it.each(['#a', 'x', '"x'])('a url( followed by thousands of spaces and %s', (end) => {
    expect(timed(() => drawingWarnings(`<svg ${NS}><style>.a{fill:url(${' '.repeat(300_000)}${end})}</style></svg>`))).toBeLessThan(LIMIT_MS);
  });

  it('one id thousands of times, pointing at a large group', () => {
    const svg = `<svg ${NS} role="img" aria-labelledby="${'a '.repeat(20_000)}"><g id="a">${'<g/>'.repeat(5000)}</g></svg>`;
    expect(timed(() => checkSvgA11y(svg))).toBeLessThan(LIMIT_MS);
  });

  it.each([['<img '], ['<img "'], ["<video '"]])('thousands of %s in HTML', (tag) => {
    expect(timed(() => elementsWithoutSize(tag.repeat(50_000)))).toBeLessThan(LIMIT_MS);
  });

  it('thousands of ids in aria-labelledby', () => {
    const ids = Array.from({ length: 12_000 }, (_, i) => `x${i}`).join(' ');
    const svg = `<svg ${NS} role="img" aria-labelledby="${ids}">${'<g id="a"/>'.repeat(12_000)}</svg>`;
    expect(timed(() => checkSvgA11y(svg))).toBeLessThan(LIMIT_MS * 2); // parsing alone takes most of it
  });
}, 30_000);

describe('the same patterns on real files', () => {
  it('still keep a <title> with CDATA first under the root', () => {
    const moved = wrapInTranslate('<svg viewBox="0 0 9 9"><path d="M0 0"/><title><![CDATA[A < B]]></title></svg>', { x: 1, y: 0 });
    expect(moved).toBe('<svg viewBox="0 0 9 9"><title><![CDATA[A < B]]></title><g transform="translate(1 0)"><path d="M0 0"/></g></svg>');
  });

  it('still find an <img> with a long address and no quotes, as a minifier writes it', () => {
    expect(elementsWithoutSize(`<img src=data:image/png;base64,${'A'.repeat(5000)}>`)).toHaveLength(1);
  });

  it('still find an <img> whose attributes hold > and <', () => {
    expect(elementsWithoutSize('<p><img alt="a > b < c" src="x.png"></p>')).toEqual(['<img alt="a > b < c" src="x.png">']);
  });
});
