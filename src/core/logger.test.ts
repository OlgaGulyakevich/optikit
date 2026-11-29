import { afterEach, describe, expect, it, vi } from 'vitest';
import { logger } from './logger.js';

afterEach(() => {
  vi.restoreAllMocks();
});

// Every line can carry a file name, and a file name is chosen by whoever sent the file.
describe('logger', () => {
  it('drops escape sequences and other control characters from what it prints', () => {
    const out = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    logger.error('evil\u001b[2J\u001b]0;title\u0007.svg: no name');
    expect(out).toHaveBeenCalledWith('✖ evil[2J]0;title.svg: no name');
  });

  it('keeps newlines and tabs, which multi-line snippets need', () => {
    const out = vi.spyOn(console, 'log').mockImplementation(() => undefined);
    logger.info('a\n\tb');
    expect(out).toHaveBeenCalledWith('a\n\tb');
  });
});
