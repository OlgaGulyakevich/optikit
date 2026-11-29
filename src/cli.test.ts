import { spawnSync } from 'node:child_process';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const CLI = resolve(import.meta.dirname, 'cli.ts');

// commander prints its own errors, before any optikit code runs, and they echo the arguments: an
// unquoted `*.png` in a supplied folder turns file names into arguments (security scan
// 29.11.2026, F10). Its output goes through the same filter as the logger's.
describe('commander errors', { timeout: 30_000 }, () => {
  it('reach the terminal without the control characters of an argument', () => {
    const run = spawnSync(process.execPath, ['--import', 'tsx', CLI, 'favicon', 'logo.png', 'x\u001b]0;evil\u0007.png'], {
      encoding: 'utf8',
    });

    expect(run.stderr).toContain('too many arguments');
    expect(run.stderr).not.toContain('\u001b');
    expect(run.stderr).not.toContain('\u0007');
  });
});
