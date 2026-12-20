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
      "faststart: run this, then put each result in place of its source: optikit video faststart 'public/a.mp4' 'public/b c.mp4' --out optimized",
    );
  });

  // A folder in their place would be wider than the check: node_modules, other people's files.
  it('lists every file, and gives no command when they do not fit a line', () => {
    const files = (count: number) => Array.from({ length: count }, (_, i) => `${i % 2 ? 'public' : 'dist'}/${i}.svg`);
    expect(nextStep('svg', files(12))).toMatch(/optikit svg check 'dist\/0\.svg' .*'public\/11\.svg'$/);
    expect(nextStep('svg', files(51))).not.toContain('optikit svg check');
  });

  it('checks again with the same rule', () => {
    expect(nextStep('svg', ['a.svg'], ['--require-name'])).toMatch(/optikit svg check 'a\.svg' --require-name$/);
  });

  it('gives no command for a name with a control character: the printed name would be another one', () => {
    expect(nextStep('faststart', ['public/a\nb.mp4'])).toContain('on the files listed above');
  });

  it('says what to do where no command can', () => {
    expect(nextStep('name', ['a b.png'])).toContain('--web-names');
    expect(nextStep('dims', ['index.html'])).toContain('--skip dims');
  });
});
