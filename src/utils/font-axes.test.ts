import { describe, expect, it } from 'vitest';
import { axesNote, checkPins, parsePins } from './font-axes.js';

const AXES = [
  { tag: 'opsz', min: 9, default: 14, max: 32 },
  { tag: 'wght', min: 100, default: 400, max: 900 },
  { tag: 'ROND', min: 0, default: 50, max: 100 },
];

describe('parsePins', () => {
  it('reads axis=value pairs, keeping the case of a tag', () => {
    expect(parsePins('ROND=100, opsz=14,slnt=-9.5')).toEqual({ ROND: 100, opsz: 14, slnt: -9.5 });
  });

  it.each(['ROND', 'ROND=', 'ROND=round', 'ROUND=100', 'ROND=1,,opsz=2', '', 'ROND=1,ROND=2'])(
    'gives nothing for "%s" rather than guess',
    (text) => {
      expect(parsePins(text)).toBeUndefined();
    },
  );
});

describe('checkPins', () => {
  it('accepts a value inside the range, ends included', () => {
    expect(() => checkPins({ ROND: 100, opsz: 9 }, AXES)).not.toThrow();
  });

  // HarfBuzz cuts ROND=900 to 100 without a word.
  it('refuses a value outside the range and names the range', () => {
    expect(() => checkPins({ ROND: 900 }, AXES)).toThrow('ROND goes from 0 to 100, not 900');
  });

  it('refuses an axis the font does not have and lists its own', () => {
    expect(() => checkPins({ rond: 100 }, AXES)).toThrow('no axis "rond": this font has opsz, wght, ROND');
  });
});

describe('axesNote', () => {
  it('lists the axes, the heaviest first, and shows how to fix the heaviest one besides the weight', () => {
    expect(axesNote(AXES, { opsz: 280_000, wght: 290_000, ROND: 329_400 })).toBe(
      'axes: ROND 0–100 (329 KB lighter without it), wght 100–900 (290 KB), opsz 9–32 (280 KB). ' +
        'If the design keeps one at a single value, fix it: --pin ROND=50',
    );
  });

  it('still names the axes when there were too many to weigh', () => {
    expect(axesNote(AXES)).toBe(
      'axes: opsz 9–32, wght 100–900, ROND 0–100. Each adds weight. If the design keeps one at a single value, fix it: --pin opsz=14',
    );
  });

  // The line is a command to copy, and the tag was chosen by whoever made the font.
  it('suggests only an axis whose tag --pin can read', () => {
    const odd = [{ tag: '$(a)', min: 0, default: 1, max: 2 }, { tag: 'wght', min: 100, default: 400, max: 900 }];
    expect(axesNote(odd, { '$(a)': 9000, wght: 1000 })).toContain('--pin wght=400');
  });
});
