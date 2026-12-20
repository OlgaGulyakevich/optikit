import { describe, expect, it } from 'vitest';
import { srcsetOf, targetSize, widthLadder } from './image-size.js';

describe('targetSize', () => {
  it('caps the long side of a landscape photo', () => {
    expect(targetSize({ width: 6720, height: 3780 }, { maxSide: 2400 })).toEqual({ width: 2400, height: 1350 });
  });

  // Rounding the width first and letting the height follow gave 2401.
  it('keeps a portrait photo within the cap to the pixel', () => {
    expect(targetSize({ width: 3779, height: 6720 }, { maxSide: 2400 })).toEqual({ width: 1350, height: 2400 });
  });

  it('never enlarges: a phone photo smaller than the cap stays as it is', () => {
    expect(targetSize({ width: 960, height: 1280 }, { maxSide: 2400 })).toEqual({ width: 960, height: 1280 });
  });

  it('halves what is left after the cap for @1x', () => {
    expect(targetSize({ width: 6000, height: 4000 }, { maxSide: 2400, scale: 0.5 })).toEqual({ width: 1200, height: 800 });
  });

  it('leaves at least one pixel of a hairline image', () => {
    expect(targetSize({ width: 5000, height: 1 }, { maxSide: 100 })).toEqual({ width: 100, height: 1 });
  });
});

describe('widthLadder', () => {
  it('sorts the widths and drops a repeated one', () => {
    expect(widthLadder([1600, 800, 1600, 2400], 6000)).toEqual([800, 1600, 2400]);
  });

  it('puts the source width in place of the ones it cannot reach', () => {
    expect(widthLadder([800, 1600, 2400, 3200], 2000)).toEqual([800, 1600, 2000]);
  });

  it('gives the source width alone when it is below every step', () => {
    expect(widthLadder([800, 1600], 640)).toEqual([640]);
  });

  it('does not repeat a source width that is one of the steps', () => {
    expect(widthLadder([800, 1600, 2400], 1600)).toEqual([800, 1600]);
  });
});

describe('srcsetOf', () => {
  it('lists each file with its width', () => {
    expect(srcsetOf([{ path: 'photos/a-800.webp', width: 800 }, { path: 'photos/a-1600.webp', width: 1600 }])).toBe(
      'photos/a-800.webp 800w, photos/a-1600.webp 1600w',
    );
  });

  // A space ends the address in srcset, and # cuts it.
  it('encodes a name that would break the list', () => {
    expect(srcsetOf([{ path: 'my photos/a #1-800.webp', width: 800 }])).toBe('my%20photos/a%20%231-800.webp 800w');
  });
});
