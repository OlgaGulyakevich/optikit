import { describe, expect, it } from 'vitest';
import { nextStep, shellQuote } from './next-step.js';

describe('shellQuote', () => {
  // An agent runs the printed command as it stands, and whoever sent the files chose the names.
  it.each([
    ['public/hero.mp4', "'public/hero.mp4'"],
    ['a; rm -rf ~.mp4', "'a; rm -rf ~.mp4'"],
    ['$(touch x).mp4', "'$(touch x).mp4'"],
    ["it's.mp4", "'it'\\''s.mp4'"],
    ['-y.mp4', "'./-y.mp4'"],
  ])('%s', (name, quoted) => {
    expect(shellQuote(name)).toBe(quoted);
  });
});

describe('nextStep', () => {
  it('gives a command for the clips that wait', () => {
    expect(nextStep('faststart', ['public/a.mp4', 'public/b c.mp4'], ['public'])).toBe(
      "faststart: run this, then put each result in place of its source: optikit video faststart 'public/a.mp4' 'public/b c.mp4' --out optimized",
    );
  });

  // The common folder of public/ and dist/ is the whole project, node_modules included.
  it('names what was checked instead of a long list, and nothing wider', () => {
    const files = Array.from({ length: 12 }, (_, i) => `${i % 2 ? 'public' : 'dist'}/${i}.svg`);
    expect(nextStep('svg', files, ['public', 'dist'])).toBe(
      "svg: correct each file as its line says, then run: optikit svg check 'public' 'dist'",
    );
  });

  it('checks again with the same rule', () => {
    expect(nextStep('svg', ['a.svg'], ['a.svg'], ['--require-name'])).toMatch(/optikit svg check 'a\.svg' --require-name$/);
  });

  // A line feed cannot be carried in a printed command: the logger would change the name.
  it('names the folder when a file name holds a control character, and no command when that does too', () => {
    expect(nextStep('faststart', ['public/a\nb.mp4'], ['public'])).toContain("faststart 'public' --out");
    expect(nextStep('faststart', ['a\nb.mp4'], ['a\nb.mp4'])).not.toContain('optikit');
  });

  it('says what to do where no command can', () => {
    expect(nextStep('name', ['a b.png'], ['.'])).toContain('--web-names');
    expect(nextStep('dims', ['index.html'], ['.'])).toContain('--skip dims');
  });
});
