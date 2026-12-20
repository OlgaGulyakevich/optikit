import { describe, expect, it } from 'vitest';
import { av1Codecs, av1Name, sourcePair } from './av1-source.js';

describe('av1Codecs', () => {
  // Values checked against ffprobe on files this tool wrote: level 8 is AV1 level 4.0.
  it('names the profile, the level and the bit depth a browser asks about', () => {
    expect(av1Codecs({ level: 8, audio: false })).toBe('av01.0.08M.10');
    expect(av1Codecs({ level: 13, audio: true })).toBe('av01.0.13M.10, mp4a.40.2');
  });
});

describe('av1Name', () => {
  it('stands next to the H.264 file', () => {
    expect(av1Name('out/video/hero.mp4')).toBe('out/video/hero.av1.mp4');
  });
});

describe('sourcePair', () => {
  it('puts AV1 first: a browser takes the first source it can play', () => {
    expect(sourcePair('video/hero one.mp4', 'av01.0.08M.10')).toBe(
      [
        `<source src="video/hero%20one.av1.mp4" type='video/mp4; codecs="av01.0.08M.10"'>`,
        '<source src="video/hero%20one.mp4" type="video/mp4">',
      ].join('\n'),
    );
  });

  it('cannot be broken out of by a file name', () => {
    expect(sourcePair('"><script>.mp4', 'av01.0.08M.10')).not.toContain('<script>');
  });
});
