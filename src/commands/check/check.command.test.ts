import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, relative } from 'node:path';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { logger } from '../../core/logger.js';
import { siteCheckCommand, type Defect } from './check.command.js';

/** An MP4 atom: 4-byte size, 4-letter type, zeroed body. */
const atom = (type: string, body: number): Uint8Array => {
  const out = new Uint8Array(8 + body);
  new DataView(out.buffer).setUint32(0, out.length);
  [...type].forEach((ch, i) => (out[4 + i] = ch.charCodeAt(0)));
  return out;
};

let site: string;

beforeAll(async () => {
  site = await mkdtemp(join(tmpdir(), 'optikit-check-'));
  await mkdir(join(site, 'video'));
  await mkdir(join(site, 'node_modules'));
  await writeFile(join(site, 'video', 'hero.mp4'), Buffer.concat([atom('ftyp', 16), atom('mdat', 200), atom('moov', 40)]));
  await writeFile(join(site, 'icon one.svg'), '<svg xmlns="http://www.w3.org/2000/svg" aria-hidden="true"><path d="M0 0h1v1z"/></svg>');
  await writeFile(join(site, 'logo.svg'), '<svg xmlns="http://www.w3.org/2000/svg" role="img"><path d="M0 0h1v1z"/></svg>');
  await writeFile(join(site, 'index.html'), '<img src="/a.webp" alt="" width="10" height="10"><img src="/b.webp" alt="B">');
  await writeFile(join(site, 'ok.webp'), 'not checked, only named');
  await writeFile(join(site, 'node_modules', 'bad name.svg'), 'ignored');
});

afterAll(async () => {
  await rm(site, { recursive: true, force: true });
});

afterEach(() => {
  vi.restoreAllMocks();
});

/** Run with --json and return what it printed, parsed. */
const runJson = async (options: Record<string, unknown> = {}) => {
  const info = vi.spyOn(logger, 'info').mockImplementation(() => undefined);
  const outcome = await siteCheckCommand.run({ input: [site], json: true, ...options }).then(
    () => 'passed',
    (error: unknown) => (error instanceof Error ? error.message : String(error)),
  );
  const report = JSON.parse(String(info.mock.calls[0]?.[0])) as { checked: number; defects: Defect[]; unread: { file: string }[]; next: string[] };
  return { outcome, report };
};

describe('check', () => {
  it('finds one defect of each kind and skips node_modules', async () => {
    const { outcome, report } = await runJson();

    expect(report.checked).toBe(5);
    expect(report.defects.map((d) => [d.file.replace(site, ''), d.kind])).toEqual([
      ['/icon one.svg', 'name'],
      ['/index.html', 'dims'],
      ['/logo.svg', 'svg'],
      ['/video/hero.mp4', 'faststart'],
    ]);
    const [summary, ...next] = outcome.split('\n');
    expect(summary).toBe('4 defect(s) in 5 file(s) checked (faststart 1, svg 1, name 1, dims 1).');
    expect(next.map((line) => line.replaceAll(site, ''))).toEqual([
      "Next, faststart: run this, then put each result in place of its source: optikit video faststart '/video/hero.mp4' --out optimized",
      "Next, svg: correct each file as its line says, then run: optikit svg check '/logo.svg'",
      expect.stringMatching(/^Next, name: .*--web-names/),
      expect.stringMatching(/^Next, dims: .*width and height/),
    ]);
    expect(report.next).toEqual(next.map((line) => line.replace('Next, ', '')));
  });

  it('leaves out the kinds named in --skip', async () => {
    const { report } = await runJson({ skip: 'name,dims' });
    expect(report.defects.map((d) => d.kind)).toEqual(['svg', 'faststart']);
  });

  it('prints lines, not JSON, without --json', async () => {
    const error = vi.spyOn(logger, 'error').mockImplementation(() => undefined);
    await expect(siteCheckCommand.run({ input: [site], skip: 'svg,name,dims' })).rejects.toThrow('1 defect(s)');
    expect(error).toHaveBeenCalledWith(expect.stringMatching(/hero\.mp4: index \(moov\) at .* waits for the end of the file$/));
  });

  // Code review of 0.12.0, finding 3: `..` matched the hidden-folder rule, and so did a folder
  // above the input, such as a worktree under `.claude/worktrees/`.
  it('checks a folder reached through ..', async () => {
    const { report } = await runJson({ input: [relative(process.cwd(), site)] });

    expect(report.checked).toBe(5);
  });

  it('checks a folder that sits inside a hidden one', async () => {
    const root = await mkdtemp(join(tmpdir(), 'optikit-check-hidden-'));
    await mkdir(join(root, '.claude', 'site'), { recursive: true });
    await writeFile(join(root, '.claude', 'site', 'ok.webp'), '');
    await writeFile(join(root, '.claude', 'site', '.env'), '');

    const { report } = await runJson({ input: [join(root, '.claude', 'site')] });
    await rm(root, { recursive: true, force: true });

    expect(report.checked).toBe(1);
  });

  // Finding 6: the walk stopped at the files' common parent, so a folder holding all of them
  // was never named.
  it('names a bad folder that holds every file', async () => {
    const root = await mkdtemp(join(tmpdir(), 'optikit-check-folder-'));
    await mkdir(join(root, 'my images'));
    await writeFile(join(root, 'my images', 'ok.webp'), '');

    const { report } = await runJson({ input: [root] });
    await rm(root, { recursive: true, force: true });

    expect(report.defects.map((d) => [d.file.replace(root, ''), d.kind])).toEqual([['/my images/', 'name']]);
  });

  // A locked file used to be reported as "not valid SVG", which it is not.
  it.skipIf(process.platform === 'win32' || process.getuid?.() === 0)('names a file it could not read, and still reports the rest', async () => {
    const root = await mkdtemp(join(tmpdir(), 'optikit-check-locked-'));
    await writeFile(join(root, 'bad.svg'), '<svg xmlns="http://www.w3.org/2000/svg" role="img"/>');
    await writeFile(join(root, 'locked.svg'), '<svg xmlns="http://www.w3.org/2000/svg"/>', { mode: 0o000 });

    const { report, outcome } = await runJson({ input: [root] });
    await rm(root, { recursive: true, force: true });

    expect(report.checked).toBe(1);
    expect(report.defects.map(({ file }) => file.replace(root, ''))).toEqual(['/bad.svg']);
    expect(report.unread.map(({ file }) => file.replace(root, ''))).toEqual(['/locked.svg']);
    expect(outcome).toContain('1 file(s) could not be read, so the check is not complete');
  });

  it('fails when it finds nothing to check, so a typo in a build script does not switch it off', async () => {
    vi.spyOn(logger, 'info').mockImplementation(() => undefined);
    await expect(siteCheckCommand.run({ input: [join(site, 'missing')] })).rejects.toThrow('nothing was checked');
  });
});
