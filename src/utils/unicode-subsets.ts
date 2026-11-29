/**
 * Character subsets for `font --subset`, after the ones Google Fonts serves, so a font cut here
 * covers what the same subset covers there. Each range is [first, last] code point.
 */
export const SUBSETS = {
  latin: [
    [0x0000, 0x00ff], [0x0131, 0x0131], [0x0152, 0x0153], [0x02bb, 0x02bc], [0x02c6, 0x02c6],
    [0x02da, 0x02da], [0x02dc, 0x02dc], [0x0304, 0x0304], [0x0308, 0x0308], [0x0329, 0x0329],
    [0x2000, 0x206f], [0x20ac, 0x20ac], [0x2122, 0x2122], [0x2191, 0x2191], [0x2193, 0x2193],
    [0x2212, 0x2212], [0x2215, 0x2215], [0xfeff, 0xfeff], [0xfffd, 0xfffd],
  ],
  'latin-ext': [
    [0x0100, 0x02ba], [0x02bd, 0x02c5], [0x02c7, 0x02cc], [0x02ce, 0x02d7], [0x02dd, 0x02ff],
    [0x0304, 0x0304], [0x0308, 0x0308], [0x0329, 0x0329], [0x1d00, 0x1dbf], [0x1e00, 0x1e9f],
    [0x1ef2, 0x1eff], [0x2020, 0x2020], [0x20a0, 0x20ab], [0x20ad, 0x20c0], [0x2113, 0x2113],
    [0x2c60, 0x2c7f], [0xa720, 0xa7ff],
  ],
  cyrillic: [[0x0301, 0x0301], [0x0400, 0x045f], [0x0490, 0x0491], [0x04b0, 0x04b1], [0x2116, 0x2116]],
  'cyrillic-ext': [
    [0x0460, 0x052f], [0x1c80, 0x1c8a], [0x20b4, 0x20b4], [0x2de0, 0x2dff], [0xa640, 0xa69f], [0xfe2e, 0xfe2f],
  ],
  greek: [
    [0x0370, 0x0377], [0x037a, 0x037f], [0x0384, 0x038a], [0x038c, 0x038c], [0x038e, 0x03a1], [0x03a3, 0x03ff],
  ],
} as const satisfies Record<string, readonly (readonly [number, number])[]>;

export type SubsetName = keyof typeof SUBSETS;

export const SUBSET_NAMES = Object.keys(SUBSETS) as [SubsetName, ...SubsetName[]];

/** Every code point of the subsets, sorted, each once. */
const codePointsOf = (names: readonly SubsetName[]): number[] => {
  const points = new Set<number>();
  for (const name of names) {
    for (const [first, last] of SUBSETS[name]) {
      for (let cp = first; cp <= last; cp += 1) points.add(cp);
    }
  }
  return [...points].sort((a, b) => a - b);
};

/** The characters of the subsets as one string: what the subsetter keeps glyphs for. */
export const subsetText = (names: readonly SubsetName[]): string =>
  String.fromCodePoint(...codePointsOf(names));

const hex = (cp: number): string => cp.toString(16).toUpperCase().padStart(4, '0');

/** The CSS `unicode-range` of the subsets: runs merged, `U+0400-045F, U+2116`. */
export const unicodeRange = (names: readonly SubsetName[]): string => {
  const runs: [number, number][] = [];
  for (const cp of codePointsOf(names)) {
    const last = runs.at(-1);
    if (last && cp === last[1] + 1) last[1] = cp;
    else runs.push([cp, cp]);
  }
  return runs.map(([first, last]) => (first === last ? `U+${hex(first)}` : `U+${hex(first)}-${hex(last)}`)).join(', ');
};
