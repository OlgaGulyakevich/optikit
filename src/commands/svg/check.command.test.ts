import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { captureOutput } from '../../testing/capture-output.js';
import { runSvgCheck } from './check.command.js';

let dir: string;

beforeAll(async () => {
  dir = await mkdtemp(join(tmpdir(), 'optikit-svg-check-'));
  await writeFile(join(dir, 'named.svg'), '<svg xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Play"><path d="M0 0h1v1z"/></svg>');
  await writeFile(join(dir, 'icon.svg'), '<svg xmlns="http://www.w3.org/2000/svg"><path d="M0 0h1v1z"/></svg>');
});

afterAll(async () => {
  await rm(dir, { recursive: true, force: true });
});

describe('svg check', () => {
  it('passes an icon with no name of its own, and says it must be named or hidden where it is used', async () => {
    const { out } = captureOutput();

    await expect(runSvgCheck({ input: [dir] })).resolves.toBeUndefined();
    expect(out.join('\n')).toContain('1 SVG(s) have no name of their own');
  });

  it('fails the same icon with --require-name, naming the file', async () => {
    const { err } = captureOutput();

    await expect(runSvgCheck({ input: [dir], requireName: true })).rejects.toThrow('1 of 2 SVG(s) failed');
    expect(err.join('\n')).toContain('icon.svg: no accessible name');
  });

  it('fails when it finds nothing to check, so a typo in a build script does not switch it off', async () => {
    await expect(runSvgCheck({ input: [join(dir, 'missing')] })).rejects.toThrow('nothing was checked');
  });
});
