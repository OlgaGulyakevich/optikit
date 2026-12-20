import { copyFile, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { logger } from '../../core/logger.js';
import { fontInfoOf } from '../../tools/font.tool.js';
import { isItalic, parsePins } from '../../utils/font-axes.js';
import { fontCommand } from './font.command.js';

const FIXTURE = new URL('./fixtures/Roboto-400.ttf', import.meta.url);
const VARIABLE = new URL('./fixtures/Inter-axes.ttf', import.meta.url);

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

// One client font went from 427 KB to 57 KB when two axes the site did not use were fixed (OLG-446).
describe('font --pin', () => {
  const runOn = async (name: string, options: Record<string, unknown>) => {
    const folder = join(root, name);
    await mkdir(folder);
    await copyFile(VARIABLE, join(folder, 'inter.ttf'));
    const out = join(root, `${name}-out`);
    await fontCommand.run({ input: [folder], out, ...options });
    return { woff2: await readFile(join(out, 'inter.woff2')), css: await readFile(join(out, 'fonts.css'), 'utf8') };
  };

  it('fixes one axis, keeps the other, and the file gets lighter', async () => {
    quiet();
    const whole = await runOn('whole', {});
    const pinned = await runOn('pinned', { pin: 'opsz=32' });

    expect((await fontInfoOf(whole.woff2)).axes.map(({ tag }) => tag)).toEqual(['opsz', 'wght']);
    expect((await fontInfoOf(pinned.woff2)).axes.map(({ tag }) => tag)).toEqual(['wght']);
    expect(pinned.woff2.length).toBeLessThan(whole.woff2.length);
    expect(pinned.css).toContain('font-weight: 100 900;');
  });

  it('writes the one weight into the rule when the weight is fixed', async () => {
    quiet();
    expect((await runOn('weight', { pin: 'wght=600' })).css).toContain('font-weight: 600;');
  });

  it.each([
    ['ital=1', 'italic'],
    ['slnt=-10', 'italic'],
    ['slnt=0', 'normal'],
    ['ital=0,slnt=-10', 'italic'],
  ])('--pin %s writes font-style: %s into the rule', (pin, style) => {
    const pins = parsePins(pin);
    expect(isItalic({ italic: false }, pins)).toBe(style === 'italic');
  });

  it('fails a font that lacks the axis, and writes nothing for it', async () => {
    quiet();
    const error = vi.spyOn(logger, 'error');
    await expect(runOn('typo', { pin: 'OPSZ=14' })).rejects.toThrow('1 of 1');
    expect(error.mock.calls.flat().join('\n')).toContain('no axis "OPSZ": this font has opsz, wght');
    await expect(readFile(join(root, 'typo-out', 'inter.woff2'))).rejects.toThrow();
  });

  it('says that a static font has nothing to fix, and still writes it', async () => {
    quiet();
    const warn = vi.spyOn(logger, 'warn');
    const out = join(root, 'static-out');
    await fontCommand.run({ input: [join(input, 'z-roboto.ttf')], out, pin: 'wght=400' });
    expect(warn.mock.calls.flat().join('\n')).toContain('not a variable font');
    expect((await readFile(join(out, 'z-roboto.woff2'))).length).toBeGreaterThan(0);
  });

  it('refuses a list it cannot read', async () => {
    await expect(fontCommand.run({ input: [input], pin: 'opsz' })).rejects.toThrow(/ROND=100,opsz=14/);
  });
});
