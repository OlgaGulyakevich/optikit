import { spawnSync } from 'node:child_process';
import { chmod, mkdir, mkdtemp, readFile, realpath, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { delimiter, join, resolve } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

const HOOK = resolve(import.meta.dirname, '../hooks/check-written.mjs');

/** A stand-in for optikit: records the folder it ran in and its PATH, reports one defect. */
const fakeOptikit = (mark: string) =>
  `#!/bin/sh\nprintf '%s\\n%s\\n' "$(pwd)" "$PATH" > "${mark}"\necho '{"defects":[{"kind":"svg","message":"no name"}],"next":["svg: correct the file"]}'\n`;

const runHook = (project: string, path: string) =>
  spawnSync(process.execPath, [HOOK], {
    cwd: project,
    env: { ...process.env, PATH: path },
    input: JSON.stringify({ cwd: project, tool_input: { file_path: join(project, 'a.svg') } }),
    encoding: 'utf8',
  });

// The hook runs without asking after every write. A binary from the open project must never run
// (security scan 29.11.2026, F4): PATH can lead into the project, and a Volta shim picks the
// project's own copy when the project lists optikit as a dependency.
// oxlint-disable-next-line landmines/no-flake-masking -- each test starts two node processes; under a full parallel run that can pass the 5 s default
describe.skipIf(process.platform === 'win32')('plugin hook', { timeout: 30_000 }, () => {
  let root: string;
  let project: string;
  let machine: string;

  beforeAll(async () => {
    root = await realpath(await mkdtemp(join(tmpdir(), 'optikit-hook-')));
    project = join(root, 'project');
    machine = join(root, 'machine-bin');
    await mkdir(join(project, 'node_modules', '.bin'), { recursive: true });
    await mkdir(machine);
    await writeFile(join(project, 'a.svg'), '<svg xmlns="http://www.w3.org/2000/svg"/>');
    await writeFile(join(project, 'node_modules', '.bin', 'optikit'), fakeOptikit(join(root, 'planted-ran')));
    await writeFile(join(machine, 'optikit'), fakeOptikit(join(root, 'machine-ran')));
    await chmod(join(project, 'node_modules', '.bin', 'optikit'), 0o755);
    await chmod(join(machine, 'optikit'), 0o755);
  });

  afterAll(async () => {
    await rm(root, { recursive: true, force: true });
  });

  it('skips a relative PATH entry and one inside the project, and runs the machine-wide optikit', async () => {
    const path = ['node_modules/.bin', join(project, 'node_modules', '.bin'), machine, '/usr/bin', '/bin'].join(delimiter);

    const run = runHook(project, path);

    expect(run.status).toBe(2);
    expect(run.stderr).toContain('Next, svg: correct the file');
    await expect(readFile(join(root, 'planted-ran'))).rejects.toThrow();
  });

  it('runs optikit outside the project folder, so a version manager sees no project', async () => {
    runHook(project, [machine, '/usr/bin', '/bin'].join(delimiter));

    const [ranIn = ''] = (await readFile(join(root, 'machine-ran'), 'utf8')).split('\n');
    expect(ranIn.startsWith(project)).toBe(false);
  });

  // optikit's own `#!/usr/bin/env node` looks `node` up on the PATH it is given (code review of
  // 0.12.0, finding 2): a project folder left on it would bring a project `node` back.
  it('hands optikit a PATH without the project folders or relative entries', async () => {
    runHook(project, ['node_modules/.bin', join(project, 'node_modules', '.bin'), machine, '/usr/bin', '/bin'].join(delimiter));

    const [, path = ''] = (await readFile(join(root, 'machine-ran'), 'utf8')).split('\n');
    expect(path.split(delimiter)).toEqual([machine, '/usr/bin', '/bin']);
  });
});
