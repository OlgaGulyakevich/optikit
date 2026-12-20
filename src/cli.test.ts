import { spawnSync } from 'node:child_process';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

const CLI = resolve(import.meta.dirname, 'cli.ts');

// commander prints its own errors, before any optikit code runs, and they echo the arguments: an
// unquoted `*.png` in a supplied folder turns file names into arguments (security scan
// 29.11.2026, F10). Its output goes through the same filter as the logger's.
// oxlint-disable-next-line landmines/no-flake-masking -- each test starts the CLI through tsx: the time is a real start, there is no event to wait for
describe('commander errors', { timeout: 30_000 }, () => {
  it('reach the terminal without the control characters of an argument', () => {
    const run = spawnSync(process.execPath, ['--import', 'tsx', CLI, 'favicon', 'logo.png', 'x\u001b]0;evil\u0007.png'], {
      encoding: 'utf8',
    });

    expect(run.stderr).toContain('too many arguments');
    expect(run.stderr).not.toContain('\u001b');
    expect(run.stderr).not.toContain('\u0007');
  });

  // Code review of 0.12.0, finding 7: a line feed survived, so a name could start a line of its
  // own, such as a CI log command.
  it('cannot start a line of their own from an argument', () => {
    const run = spawnSync(process.execPath, ['--import', 'tsx', CLI, 'favicon', 'logo.png', 'x\n::error::fake.png'], {
      encoding: 'utf8',
    });

    expect(run.stderr).toContain('too many arguments');
    expect(run.stderr).not.toContain('\n::error::');
  });
});

// The contract for CI, the plugin hook and agents (OLG-352), the same as motion-debug's.
// oxlint-disable-next-line landmines/no-flake-masking -- each test starts the CLI four times, which passes the 5 s default on a busy machine
describe('exit codes of the gates', { timeout: 60_000 }, () => {
  const exitOf = (...args: string[]) => spawnSync(process.execPath, ['--import', 'tsx', CLI, ...args], { encoding: 'utf8' }).status;
  let dir: string;

  beforeAll(async () => {
    dir = await mkdtemp(join(tmpdir(), 'optikit-exit-'));
    await writeFile(join(dir, 'good.svg'), '<svg xmlns="http://www.w3.org/2000/svg" aria-hidden="true"/>');
    await writeFile(join(dir, 'bad.svg'), '<svg xmlns="http://www.w3.org/2000/svg" role="img"/>');
  });

  afterAll(async () => {
    await rm(dir, { recursive: true, force: true });
  });

  it.each(['check', 'svg check'])('%s: 0 clean, 2 defects, 1 nothing to check or a bad flag', (command) => {
    const words = command.split(' ');
    expect(exitOf(...words, join(dir, 'good.svg'))).toBe(0);
    expect(exitOf(...words, dir)).toBe(2);
    expect(exitOf(...words, join(dir, 'typo'))).toBe(1);
    expect(exitOf(...words, dir, '--no-such-flag')).toBe(1);
  });
});
