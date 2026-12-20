import { copyFile, lstat, mkdir, stat, unlink } from 'node:fs/promises';
import { dirname, extname, isAbsolute, join, normalize, parse, posix, relative, sep } from 'node:path';
import { glob } from 'tinyglobby';
import { toPosixPath } from '../utils/posix-path.js';

/**
 * Filesystem helpers shared across tools. Path/name building lives in
 * `utils/naming.ts`; this module only touches the disk.
 */

/** Resolve to `true` if something exists at `path`, `false` otherwise. */
export const fileExists = async (path: string): Promise<boolean> => {
  try {
    await stat(path);
    return true;
  } catch {
    return false;
  }
};

/** Delete the file at `path` if it exists; a no-op when it does not. */
export const deleteFileIfExists = async (path: string): Promise<void> => {
  if (await fileExists(path)) {
    await unlink(path);
  }
};

/** `dir` relative to `base` when it sits strictly inside it, otherwise undefined. */
const nestedPath = (base: string, dir: string): string | undefined => {
  const path = relative(base, dir);
  const outside = path === '' || path === '..' || path.startsWith(`..${sep}`) || isAbsolute(path);
  return outside ? undefined : toPosixPath(path);
};

/**
 * Make the folder for `output`, refusing to write through a symbolic link.
 *
 * A tree from someone else (a cloned repository, a client's archive) can arrive
 * with links already in the output folder, `optimized/a.svg -> ~/.zshrc`, and
 * every writer (fs, sharp, ffmpeg) follows them. Each step from `outRoot` down
 * to the file itself is checked before any folder is made, so nothing is
 * created behind a link either. A relative `outRoot` is checked the same way
 * from the working folder: the default `optimized` can arrive as a link too.
 * An absolute one is used as it resolves: the person typed it, and `/tmp` on
 * macOS is itself a link.
 *
 * With `source`, an output that is that very file (`trim icons --out icons`) is refused too:
 * sources are never changed. Compared by device and inode, so `A.png` against `a.png` on a
 * case-insensitive disk counts as the same file.
 *
 * @throws Error naming the link or the source, or when `output` is not inside `outRoot`
 */
export const prepareOutput = async (output: string, outRoot: string, source?: string): Promise<void> => {
  const steps = nestedPath(outRoot, output);
  if (steps === undefined) throw new Error(`${output}: outside the output folder "${outRoot}", not written.`);

  const absolute = isAbsolute(outRoot);
  const rootSteps = absolute ? [] : toPosixPath(normalize(outRoot)).split('/');
  let path = absolute ? outRoot : '';
  for (const [i, step] of [...rootSteps, ...steps.split('/')].entries()) {
    path = path === '' ? step : join(path, step);
    const stats = await lstat(path).catch(() => undefined);
    if (stats === undefined) break; // nothing deeper exists either
    if (!stats.isSymbolicLink()) continue;
    // A link in the --out path itself can be the project's own (Laravel's public/storage): an
    // absolute --out is used as it resolves, so that is the way round it.
    const own = i < rootSteps.length ? ' If the link is yours, pass --out as an absolute path.' : '';
    throw new Error(`${path} is a symbolic link: optikit does not write through one. Remove it, or pick another --out.${own}`);
  }
  await mkdir(dirname(output), { recursive: true });

  if (source === undefined) return;
  const [out, src] = await Promise.all([stat(output).catch(() => undefined), stat(source)]);
  if (out !== undefined && out.dev === src.dev && out.ino === src.ino) {
    throw new Error(`${output} is the source file itself: optikit does not change sources. Pick another --out.`);
  }
};

/**
 * Find files for `input`: a file, a directory (expanded recursively), or a glob
 * pattern; several of them at once, each file found once. Sorted for deterministic, stable output.
 *
 * The disk is asked first, because a real name can look like a pattern: `(1)` in
 * `a (1).mp4` is a glob group, so as a pattern it only matches `a 1.mp4`.
 *
 * Paths come back in the same form they went in: relative stays relative to
 * cwd, absolute stays absolute (instead of `../../../../private/tmp/…`). The
 * separator is always `/`, on Windows too, as the rest of the pipeline expects.
 *
 * A directory run skips `outDir` when it sits inside the input: the default output
 * folder usually does, and a second run would otherwise process the first one's
 * files into `optimized/optimized/`. A file named directly is always taken.
 *
 * Symbolic links met on the way are not followed: a supplied folder holding
 * `photos/more -> ~/Pictures` would otherwise pull the person's own files into the output.
 */
export const collectInputs = async (input: string | readonly string[], outDir?: string): Promise<string[]> => {
  if (typeof input !== 'string') {
    const found = await Promise.all(input.map((one) => collectInputs(one, outDir)));
    return [...new Set(found.flat())].sort();
  }
  const onDisk = await stat(input).catch(() => undefined);
  const path = toPosixPath(normalize(input));

  if (onDisk?.isFile()) return [path];
  if (onDisk?.isDirectory()) {
    const output = outDir === undefined ? undefined : nestedPath(input, outDir);
    const files = await glob('**/*', { cwd: input, followSymbolicLinks: false });
    return files
      .filter((file) => output === undefined || !file.startsWith(`${output}/`))
      .map((file) => posix.join(path, file))
      .sort();
  }

  // Links are not followed, so a folder cannot pull in files from outside it. tinyglobby then
  // finds nothing for an absolute pattern whose fixed part passes through a link (`/tmp` on
  // macOS), so such a pattern goes from the disk root as cwd, where it is found.
  const pattern = toPosixPath(input);
  const disk = isAbsolute(input) ? parse(pattern).root : '';
  const files = await glob(pattern.slice(disk.length), {
    expandDirectories: true,
    absolute: disk !== '',
    followSymbolicLinks: false,
    ...(disk === '' ? {} : { cwd: disk }),
  });
  return files.sort();
};

/** Whether an input asks for `ext` by its ending: `a.svg`, `*.svg`, `*.{svg,png}`. A folder named `svg-icons` does not. */
const asksFor = (input: string, ext: string): boolean =>
  new RegExp(`\\.(?:${ext}|\\{(?:[^{}/]*,)?${ext}(?:,[^{}/]*)?\\})$`, 'i').test(input);

/**
 * Like `collectInputs`, but files ending in `ext` are taken only when they are named: as a file, or
 * by a pattern that ends in it. For a format that usually lies in a folder for another reason, such
 * as icons beside the photos. Those left out come back too, for the message.
 *
 * @param ext - without the dot, lowercase
 */
export const collectNamed = async (
  inputs: readonly string[],
  outDir: string,
  ext: string,
): Promise<{ files: string[]; leftOut: string[] }> => {
  const taken = new Set<string>();
  const left = new Set<string>();
  for (const input of inputs) {
    const folder = (await stat(input).catch(() => undefined))?.isDirectory() === true;
    const named = !folder && asksFor(input, ext);
    for (const file of await collectInputs(input, outDir)) {
      (named || extname(file).toLowerCase() !== `.${ext}` ? taken : left).add(file);
    }
  }
  return { files: [...taken].sort(), leftOut: [...left].filter((file) => !taken.has(file)).sort() };
};

/**
 * "Never make it worse": if `output` is not smaller than `input`, overwrite it
 * with a copy of `input`. Only valid when output is a same-format, same-size
 * re-encode of the source. Returns true if the original was kept.
 */
export const keepSmaller = async (input: string, output: string): Promise<boolean> => {
  const [src, out] = await Promise.all([stat(input), stat(output)]);
  if (out.size >= src.size) {
    await copyFile(input, output);
    return true;
  }
  return false;
};
