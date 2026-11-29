import { mkdir, mkdtemp, readdir, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve, sep } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { collectInputs, prepareOutput } from './file.service.js';

// Names a person actually gives files, each one a glob metacharacter that used
// to make the file invisible. All are legal on Windows too.
const SPECIAL_NAMES = [
  'Ниша - что в ролике (12 с).mp4',
  'a (1).mp4',
  'take [2].mp4',
  'final {v2}.mp4',
  'a!b.mp4',
  '#1.mp4',
];

// Inside node_modules so the path is relative and on one drive on every OS, and
// an interrupted run leaves nothing in the repo.
let dir: string;
const forward = (path: string) => path.split(sep).join('/');

beforeAll(async () => {
  dir = await mkdtemp(join('node_modules', '.optikit-test-'));
  await mkdir(join(dir, 'clips (old)', 'nested'), { recursive: true });
  await Promise.all([
    ...SPECIAL_NAMES.map((name) => writeFile(join(dir, name), '')),
    writeFile(join(dir, 'plain.mp4'), ''),
    writeFile(join(dir, 'clips (old)', 'one.mp4'), ''),
    writeFile(join(dir, 'clips (old)', 'nested', 'two.mp4'), ''),
  ]);
});

afterAll(async () => {
  await rm(dir, { recursive: true, force: true });
});

describe('collectInputs', () => {
  it.each(SPECIAL_NAMES)('finds a file named %s', async (name) => {
    expect(await collectInputs(join(dir, name))).toEqual([`${forward(dir)}/${name}`]);
  });

  it('expands a directory whose name has parentheses', async () => {
    expect(await collectInputs(join(dir, 'clips (old)'))).toEqual([
      `${forward(dir)}/clips (old)/nested/two.mp4`,
      `${forward(dir)}/clips (old)/one.mp4`,
    ]);
  });

  it('expands a directory given with a trailing separator', async () => {
    expect(await collectInputs(`${join(dir, 'clips (old)')}${sep}`)).toHaveLength(2);
  });

  it('still treats anything that is not on disk as a glob pattern', async () => {
    expect(await collectInputs(`${forward(dir)}/p*.mp4`)).toEqual([`${forward(dir)}/plain.mp4`]);
  });

  it('returns nothing for a path that does not exist', async () => {
    expect(await collectInputs(join(dir, 'missing.mp4'))).toEqual([]);
  });

  it('keeps an absolute path absolute', async () => {
    const absolute = resolve(dir, 'a (1).mp4');
    expect(await collectInputs(absolute)).toEqual([forward(absolute)]);
  });

  it('keeps an absolute directory absolute', async () => {
    const absolute = resolve(dir, 'clips (old)');
    expect(await collectInputs(absolute)).toEqual([
      `${forward(absolute)}/nested/two.mp4`,
      `${forward(absolute)}/one.mp4`,
    ]);
  });

  describe('with an output folder inside the input', () => {
    beforeAll(async () => {
      await mkdir(join(dir, 'site', 'optimized', 'nested'), { recursive: true });
      await mkdir(join(dir, 'site', 'optimized-old'), { recursive: true });
      await Promise.all([
        writeFile(join(dir, 'site', 'photo.png'), ''),
        writeFile(join(dir, 'site', 'optimized', 'photo@1x.png'), ''),
        writeFile(join(dir, 'site', 'optimized', 'nested', 'deep.png'), ''),
        writeFile(join(dir, 'site', 'optimized-old', 'keep.png'), ''),
      ]);
    });
    const site = () => join(dir, 'site');

    // Without this the second run reprocesses the first run's output into optimized/optimized/.
    it('leaves earlier output out of a directory run', async () => {
      expect(await collectInputs(site(), join(site(), 'optimized'))).toEqual([
        `${forward(dir)}/site/optimized-old/keep.png`,
        `${forward(dir)}/site/photo.png`,
      ]);
    });

    it('still takes a file named directly, even from the output folder', async () => {
      const file = join(site(), 'optimized', 'photo@1x.png');
      expect(await collectInputs(file, join(site(), 'optimized'))).toEqual([forward(file)]);
    });

    it('keeps everything when the output folder is the input itself', async () => {
      expect(await collectInputs(site(), site())).toHaveLength(4);
    });

    it('keeps everything when the output folder is outside the input', async () => {
      expect(await collectInputs(join(site(), 'optimized'), site())).toHaveLength(2);
      expect(await collectInputs(site(), join(dir, 'elsewhere'))).toHaveLength(4);
    });
  });

  // A shell expands `*.mp4` before optikit runs, so several paths arrive at once.
  it('takes several inputs at once, each found once, sorted', async () => {
    expect(await collectInputs([join(dir, 'plain.mp4'), join(dir, 'a (1).mp4'), join(dir, 'plain.mp4')])).toEqual([
      `${forward(dir)}/a (1).mp4`,
      `${forward(dir)}/plain.mp4`,
    ]);
  });

  it('drops a leading ./ the way the glob results always did', async () => {
    expect(await collectInputs(`.${sep}${join(dir, 'plain.mp4')}`)).toEqual([`${forward(dir)}/plain.mp4`]);
  });
});

// A client's folder can hold `photos/more -> ~/Pictures` (security scan 29.11.2026, F9): walked
// through, the person's own photos would land in the output that goes back to the client.
describe('collectInputs with a link inside the folder', () => {
  let root: string;

  beforeAll(async () => {
    root = await mkdtemp(join(tmpdir(), 'optikit-walk-'));
    await mkdir(join(root, 'tree'));
    await mkdir(join(root, 'private'));
    await writeFile(join(root, 'tree', 'own.png'), '');
    await writeFile(join(root, 'private', 'mine.png'), '');
    await symlink(join(root, 'private'), join(root, 'tree', 'more'));
    await symlink(join(root, 'private', 'mine.png'), join(root, 'tree', 'linked.png'));
  });

  afterAll(async () => {
    await rm(root, { recursive: true, force: true });
  });

  it('does not follow it out of the folder', async () => {
    expect(await collectInputs(join(root, 'tree'))).toEqual([`${forward(root)}/tree/own.png`]);
  });

  it('does not follow it with a pattern either', async () => {
    expect(await collectInputs(`${forward(root)}/tree/**/*.png`)).toEqual([`${forward(root)}/tree/own.png`]);
  });
});

// A tree from someone else can arrive with links already in the output folder
// (security scan 29.11.2026, F2): every writer would follow them out of --out.
describe('prepareOutput', () => {
  let root: string;
  let out: string;
  let outside: string;

  beforeAll(async () => {
    root = await mkdtemp(join(tmpdir(), 'optikit-out-'));
    out = join(root, 'optimized');
    outside = join(root, 'outside');
    await mkdir(join(out, 'icons'), { recursive: true });
    await mkdir(outside);
    await writeFile(join(outside, 'victim.txt'), 'keep me');
    await symlink(join(outside, 'victim.txt'), join(out, 'a.svg'));
    await symlink(outside, join(out, 'linked'));
  });

  afterAll(async () => {
    await rm(root, { recursive: true, force: true });
  });

  it('refuses a link at the output path', async () => {
    await expect(prepareOutput(join(out, 'a.svg'), out)).rejects.toThrow(/symbolic link: optikit does not write through one\. Remove it, or pick another --out\.$/);
  });

  it('refuses a linked folder on the way, before making anything inside it', async () => {
    await expect(prepareOutput(join(out, 'linked', 'deep', 'b.svg'), out)).rejects.toThrow(/symbolic link/);

    expect(await readdir(outside)).toEqual(['victim.txt']);
  });

  it('refuses a path outside the output folder', async () => {
    await expect(prepareOutput(join(root, 'c.svg'), out)).rejects.toThrow(/outside/);
  });

  // `optimized -> ~` shipped in a repository: the default --out is relative, so it is the supplier's.
  it('refuses a relative output folder that is itself a link', async () => {
    await symlink(outside, join(root, 'linked-out'));
    const cwd = process.cwd();
    process.chdir(root);
    try {
      // Laravel's public/storage is a link on purpose (code review of 0.12.0, finding 9): the
      // message names the way round it.
      await expect(prepareOutput(join('linked-out', 'e.svg'), 'linked-out')).rejects.toThrow(/symbolic link.*absolute path/);
    } finally {
      process.chdir(cwd);
    }
  });

  // `trim icons --out icons` (code review of 0.12.0): sharp reads the source into memory now, so
  // its own "same file" check is gone, and the output landed on the source.
  it('refuses an output that is the source file itself', async () => {
    await mkdir(join(out, 'same'), { recursive: true });
    const source = join(out, 'same', 'own.png');
    await writeFile(source, 'source');

    await expect(prepareOutput(source, out, source)).rejects.toThrow(/source/);
  });

  it('lets a run write next to its source', async () => {
    await expect(prepareOutput(join(out, 'same', 'own.webp'), out, join(out, 'same', 'own.png'))).resolves.toBeUndefined();
  });

  it('makes the missing folders for a plain path', async () => {
    await prepareOutput(join(out, 'icons', 'new', 'd.svg'), out);

    expect(await readdir(join(out, 'icons'))).toEqual(['new']);
  });
});
