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
    expect(nextStep('faststart', ['public/a.mp4', 'public/b c.mp4'])).toBe(
      "faststart: optikit video faststart 'public/a.mp4' 'public/b c.mp4' --out optimized (then put each result in place of its source)",
    );
  });

  it('names the folder instead of a long list', () => {
    const files = Array.from({ length: 12 }, (_, i) => `public/icons/${i}.svg`);
    expect(nextStep('svg', files)).toBe(
      "svg: correct each file as its line says, then optikit svg check 'public/icons'",
    );
  });

  // A line feed cannot be carried in a printed command: the logger would change the name.
  it('names the folder when a name holds a control character', () => {
    expect(nextStep('faststart', ['public/a\nb.mp4'])).toContain("faststart 'public' --out");
  });

  it('says what to do where no command can', () => {
    expect(nextStep('name', ['a b.png'])).toContain('--web-names');
    expect(nextStep('dims', ['index.html'])).toContain('--skip dims');
  });
});
