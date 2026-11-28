import { describe, expect, it } from 'vitest';
import { describeShrink, formatBytes } from './file-size.js';

describe('formatBytes', () => {
  it('shows megabytes with two decimals from 1 MB up', () => {
    expect(formatBytes(3_414_000)).toBe('3.41 MB');
    expect(formatBytes(1_000_000)).toBe('1.00 MB');
  });

  it('shows whole kilobytes below 1 MB', () => {
    expect(formatBytes(494_300)).toBe('494 KB');
    expect(formatBytes(999_499)).toBe('999 KB');
  });
});

describe('describeShrink', () => {
  it('gives both sizes and the share saved', () => {
    expect(describeShrink(3_414_000, 494_300)).toBe('3.41 MB → 494 KB, 86% smaller');
  });

  it('says so when the output came out larger', () => {
    expect(describeShrink(500_000, 600_000)).toBe('500 KB → 600 KB, 20% larger');
  });
});
