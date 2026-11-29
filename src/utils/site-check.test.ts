import { describe, expect, it } from 'vitest';
import { elementsWithoutSize, unsafeNameReason } from './site-check.js';

describe('unsafeNameReason', () => {
  it('passes a plain web name', () => {
    expect(unsafeNameReason('hero@2x.webp')).toBeUndefined();
    expect(unsafeNameReason('Hero_Final-2.MP4')).toBeUndefined();
  });

  it('names a space', () => {
    expect(unsafeNameReason('hero final.mp4')).toBe('a space in the name: links need %20, and one typed by hand breaks');
  });

  it('names a character that cuts or changes a URL', () => {
    expect(unsafeNameReason('logo#2.svg')).toBe('"#" in the name cuts the URL short');
    expect(unsafeNameReason('a?b.png')).toBe('"?" in the name starts a query string');
    expect(unsafeNameReason('100%.png')).toBe('"%" in the name is read as an escape');
  });

  // `ü` can be stored as one code point or as `u` plus a mark: the link looks right and 404s.
  it('names a letter outside ASCII, NFC or NFD alike', () => {
    const reason = 'a letter outside ASCII ("ü"): it can be stored two ways that look the same, and the link 404s';
    expect(unsafeNameReason('zürich.mp4')).toBe(reason);
    expect(unsafeNameReason('zürich.mp4')).toBe(reason);
  });
});

describe('elementsWithoutSize', () => {
  it('lists <img> and <video> missing width or height, and passes the ones that have both', () => {
    const html = [
      '<img src="/a.webp" alt="" width="640" height="400">',
      '<img src="/b.webp" alt="B">',
      '<IMG SRC="/c.webp" width=10>',
      '<video src="/v.mp4" width="1920" height="1080"></video>',
      '<video src="/w.mp4" muted autoplay></video>',
    ].join('\n');
    expect(elementsWithoutSize(html)).toEqual(['<img src="/b.webp" alt="B">', '<IMG SRC="/c.webp" width=10>', '<video src="/w.mp4" muted autoplay>']);
  });

  it('does not mistake data-width or an attribute value for width', () => {
    expect(elementsWithoutSize('<img src="/x.webp" data-width="1" data-height="1" alt="width height">')).toHaveLength(1);
  });

  it('shortens a long tag', () => {
    const [tag] = elementsWithoutSize(`<img src="/${'x'.repeat(200)}.webp">`);
    expect(tag?.length).toBeLessThanOrEqual(81);
    expect(tag?.endsWith('…')).toBe(true);
  });
});
