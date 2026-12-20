import { readFile, stat } from 'node:fs/promises';
import { basename, dirname, extname, relative } from 'node:path';
import type { Command as Program } from 'commander';
import type { CliCommand } from '../../core/command.js';
import { describeInput } from '../../core/input.schema.js';
import { failGate } from '../../core/defects.js';
import { logger } from '../../core/logger.js';
import { collectInputs } from '../../core/file.service.js';
import { commonBaseDir } from '../../utils/naming.js';
import { nextStep } from '../../utils/next-step.js';
import { elementsWithoutSize, unsafeNameReason } from '../../utils/site-check.js';
import { checkSvgA11y } from '../../utils/svg-a11y.js';
import { MP4_FAMILY, checkFaststart, describeFailure } from '../video/read-atoms.js';
import { CHECK_KINDS, siteCheckSchema, type CheckKind } from './check.schema.js';

/** One defect: which file, which kind, what is wrong. The shape `--json` prints. */
export type Defect = { file: string; kind: CheckKind; message: string };

/** Dependencies and hidden tool folders are not what the site serves. `.` and `..` are not hidden. */
const ignored = (segment: string): boolean =>
  segment === 'node_modules' || (segment.startsWith('.') && segment !== '.' && segment !== '..');

/** A file to check, with the folder its path is judged from. */
type Served = { file: string; root: string };

/**
 * The files of one input. Hidden folders and node_modules are skipped only below the input: the
 * input itself may sit in one (a worktree under `.claude/`) or be reached through `..`. A file
 * named directly is always taken; a pattern is judged from its files' common folder.
 */
const collectServed = async (input: string): Promise<Served[]> => {
  const files = await collectInputs(input);
  if (files.length === 0) return [];
  const onDisk = await stat(input).catch(() => undefined);
  if (onDisk?.isFile()) return files.map((file) => ({ file, root: dirname(file) }));
  const root = onDisk?.isDirectory() ? input : commonBaseDir(files);
  return files.filter((file) => !relative(root, file).split(/[\\/]/).some(ignored)).map((file) => ({ file, root }));
};

/** The defects of one file, for the kinds that are on. */
const checkFile = async (file: string, on: (kind: CheckKind) => boolean): Promise<Defect[]> => {
  const ext = extname(file).toLowerCase();
  const found: Defect[] = [];
  const add = (kind: CheckKind, message: string) => found.push({ file, kind, message });

  if (on('name')) {
    const reason = unsafeNameReason(basename(file));
    if (reason) add('name', reason);
  }
  if (on('faststart') && MP4_FAMILY.test(file)) {
    const { status, fileSize } = await checkFaststart(file);
    if (!status.ok) add('faststart', describeFailure(status, fileSize));
  }
  if (on('svg') && ext === '.svg') {
    const source = await readFile(file, 'utf8');
    try {
      const result = checkSvgA11y(source);
      if (result.status === 'failed') result.problems.forEach((problem) => add('svg', problem));
    } catch {
      add('svg', 'not valid SVG: it does not parse');
    }
  }
  if (on('dims') && (ext === '.html' || ext === '.htm')) {
    for (const tag of elementsWithoutSize(await readFile(file, 'utf8'))) {
      add('dims', `${tag} lacks width or height: unless CSS sizes its box, the page jumps when it loads`);
    }
  }
  return found;
};

/** A folder's name below the input is a defect once, not once per file inside it. */
const folderDefects = (served: readonly Served[]): Defect[] => {
  const seen = new Set<string>();
  const found: Defect[] = [];
  for (const { file, root } of served) {
    let dir = dirname(file);
    while (dir !== '.' && dir !== dirname(dir) && relative(root, dir) !== '') {
      const reason = seen.has(dir) ? undefined : unsafeNameReason(basename(dir));
      seen.add(dir);
      if (reason) found.push({ file: `${dir}/`, kind: 'name', message: reason });
      dir = dirname(dir);
    }
  }
  return found;
};

/** "faststart 1, name 2": the count per kind, in the order of CHECK_KINDS. */
const countByKind = (defects: readonly Defect[]): string =>
  CHECK_KINDS.map((kind) => [kind, defects.filter((d) => d.kind === kind).length] as const)
    .filter(([, n]) => n > 0)
    .map(([kind, n]) => `${kind} ${n}`)
    .join(', ');

/** `check` — one pass over a served folder, every defect optikit knows, report only. */
export const siteCheckCommand: CliCommand = {
  name: 'check',

  register(program: Program): void {
    program
      .command('check <input...>')
      .description('Check a folder the site serves for every defect optikit knows; writes nothing, exits 2 if any, 1 if it could not check.')
      .option('--skip <kinds>', `leave out these kinds: ${CHECK_KINDS.join(', ')} (comma-separated)`)
      .option('--json', 'print one JSON object (checked, defects) instead of lines')
      .action(async (input: string[], options: Record<string, unknown>) => {
        await siteCheckCommand.run({ input, ...options });
      });
  },

  async run(raw: unknown): Promise<void> {
    const config = siteCheckSchema.parse(raw); // runtime boundary: unknown → SiteCheckConfig
    const on = (kind: CheckKind) => !config.skip.includes(kind);

    const served = (await Promise.all([config.input].flat().map(collectServed))).flat();
    const files = [...new Set(served.map(({ file }) => file))].sort();
    // Not a warning: a typo in a build script must not switch this guard off.
    if (files.length === 0) {
      if (config.json) logger.info(JSON.stringify({ checked: 0, defects: [], unread: [], next: [] }, null, 2));
      throw new Error(`No files found for "${describeInput(config.input)}", so nothing was checked.`);
    }

    // One unreadable file must not cost the report on the rest.
    const unread: { file: string; message: string }[] = [];
    const checked = await Promise.all(
      files.map((file) =>
        checkFile(file, on).catch((error: unknown) => {
          unread.push({ file, message: error instanceof Error ? error.message : String(error) });
          return [];
        }),
      ),
    );
    const defects = [...(on('name') ? folderDefects(served) : []), ...checked.flat()];
    const read = files.length - unread.length;
    const next = CHECK_KINDS.flatMap((kind) => {
      const found = [...new Set(defects.filter((defect) => defect.kind === kind).map(({ file }) => file))];
      return found.length > 0 ? [nextStep(kind, found, [config.input].flat())] : [];
    });

    if (config.json) {
      logger.info(JSON.stringify({ checked: read, defects, unread, next }, null, 2));
    } else {
      defects.forEach((defect) => logger.error(`${defect.file}: ${defect.message}`));
      unread.forEach(({ file, message }) => logger.error(`${file}: could not be read (${message})`));
    }

    if (defects.length === 0 && unread.length === 0) {
      if (!config.json) logger.success(`${files.length} file(s) checked, no defects.`);
      return;
    }
    const kinds = defects.length > 0 ? ` (${countByKind(defects)})` : '';
    failGate({ summary: `${defects.length} defect(s) in ${read} file(s) checked${kinds}.`, next, unread: unread.length });
  },
};
