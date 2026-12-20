import { describe, expect, it } from 'vitest';
import { captureOutput } from '../testing/capture-output.js';
import { logger } from './logger.js';

// Every line can carry a file name, and a file name is chosen by whoever sent the file.
describe('logger', () => {
  it('drops escape sequences and other control characters from what it prints', () => {
    const { err } = captureOutput();
    logger.error('evil\u001b[2J\u001b]0;title\u0007.svg: no name');
    expect(err).toEqual(['✖ evil[2J]0;title.svg: no name']);
  });

  // A name can hold a line feed (security scan 29.11.2026, F8). Indented, the text after it cannot
  // pass for a line of optikit's own, or for a CI log command, which must start the line.
  it('indents every line after the first, so a name cannot forge a line of its own', () => {
    const { out } = captureOutput();
    logger.success('a.svg\n✓ all 40 icons centred\n::error::fake');
    expect(out).toEqual(['✓ a.svg\n  ✓ all 40 icons centred\n  ::error::fake']);
  });

  it('leaves blank lines blank', () => {
    const { err } = captureOutput();
    logger.error('ffmpeg exited with code 1\n\nmoov atom not found');
    expect(err).toEqual(['✖ ffmpeg exited with code 1\n\n  moov atom not found']);
  });

  it('prints optikit\'s own multi-line text as written, tabs and all', () => {
    const { out } = captureOutput();
    logger.text('\nAdd to your <head>:\n\n<link rel="icon">\n\tdone');
    expect(out).toEqual(['\nAdd to your <head>:\n\n<link rel="icon">\n\tdone']);
  });
});
