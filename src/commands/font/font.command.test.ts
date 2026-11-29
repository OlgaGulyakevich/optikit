import { copyFile, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { logger } from '../../core/logger.js';
import { fontCommand } from './font.command.js';

const FIXTURE = new URL('./fixtures/Roboto-400.ttf', import.meta.url);

let root: string;
let input: string;

beforeAll(async () => {
  root = await mkdtemp(join(tmpdir(), 'optikit-font-'));
  input = join(root, 'in');
  await mkdir(input);
  await copyFile(FIXTURE, join(input, 'z-roboto.ttf'));
});

afterAll(async () => {
  await rm(root, { recursive: true, force: true });
});

afterEach(() => {
  vi.restoreAllMocks();
});

const quiet = () => {
  for (const method of ['info', 'success', 'warn', 'error'] as const) {
    vi.spyOn(logger, method).mockImplementation(() => undefined);
  }
};

describe('font', () => {
  it('writes a woff2 and an @font-face rule named after the family inside the font', async () => {
    quiet();
    const out = join(root, 'all');
    await fontCommand.run({ input: [input], out });

    const woff2 = await readFile(join(out, 'z-roboto.woff2'));
    expect(woff2.subarray(0, 4).toString('latin1')).toBe('wOF2');
    const css = await readFile(join(out, 'fonts.css'), 'utf8');
    expect(css).toContain('font-family: "Roboto";');
    expect(css).toContain('src: url("z-roboto.woff2") format("woff2");');
    expect(css).not.toContain('unicode-range');
  });

  it('adds the unicode-range of --subset to the rule', async () => {
    quiet();
    const out = join(root, 'subset');
    await fontCommand.run({ input: [input], out, subset: 'cyrillic' });

    expect(await readFile(join(out, 'fonts.css'), 'utf8')).toContain('unicode-range: U+0301, U+0400-045F');
  });

  it('names a broken file in words, still writes the good one, and fails the run', async () => {
    quiet();
    const error = vi.spyOn(logger, 'error');
    await writeFile(join(input, 'a-broken.ttf'), 'not a font');
    const out = join(root, 'batch');

    await expect(fontCommand.run({ input: [input], out })).rejects.toThrow('1 of 2');
    expect(error.mock.calls.flat().join('\n')).toContain('not a font file');
    expect((await readFile(join(out, 'z-roboto.woff2'))).length).toBeGreaterThan(0);
    await rm(join(input, 'a-broken.ttf'));
  });
});
