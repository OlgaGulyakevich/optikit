import { describe, expect, it } from 'vitest';
import { toPosixPath } from './posix-path.js';

describe('toPosixPath', () => {
  it('turns Windows separators into forward slashes', () => {
    expect(toPosixPath('C:\\Users\\Анна\\клипы (1)\\a.mp4', '\\')).toBe('C:/Users/Анна/клипы (1)/a.mp4');
  });

  it('leaves a backslash in a POSIX name alone: there it is a character, not a separator', () => {
    expect(toPosixPath('odd\\name.mp4', '/')).toBe('odd\\name.mp4');
  });
});
