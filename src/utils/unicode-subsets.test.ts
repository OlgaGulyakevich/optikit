import { describe, expect, it } from 'vitest';
import { subsetText, unicodeRange } from './unicode-subsets.js';

describe('subsetText', () => {
  it('latin covers ASCII, French and German letters and the euro sign', () => {
    const text = subsetText(['latin']);
    for (const ch of ['A', 'z', 'é', 'ü', 'ß', '€', '’']) expect(text).toContain(ch);
    expect(text).not.toContain('Ж');
  });

  it('cyrillic covers Russian letters and №, latin-ext covers Czech', () => {
    expect(subsetText(['cyrillic'])).toContain('Ж');
    expect(subsetText(['cyrillic'])).toContain('№');
    expect(subsetText(['latin-ext'])).toContain('ř');
  });

  it('lists each character once when subsets overlap', () => {
    const text = subsetText(['latin', 'latin-ext']);
    expect([...text].filter((ch) => ch === '̄')).toHaveLength(1);
  });
});

describe('unicodeRange', () => {
  it('writes single characters as U+XXXX and runs as U+XXXX-YYYY, in order', () => {
    expect(unicodeRange(['cyrillic'])).toBe('U+0301, U+0400-045F, U+0490-0491, U+04B0-04B1, U+2116');
  });

  it('merges subsets into one sorted list without repeats', () => {
    const range = unicodeRange(['cyrillic', 'latin']);
    expect(range.startsWith('U+0000-00FF, U+0131,')).toBe(true);
    expect(range.match(/U\+0304/g)).toHaveLength(1);
    expect(range.indexOf('U+0400-045F')).toBeLessThan(range.indexOf('U+2116'));
  });
});
