import { lstat, mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { Command as Program } from 'commander';
import type { CliCommand } from '../../core/command.js';
import { logger } from '../../core/logger.js';
import { skillSchema, type SkillConfig } from './skill.schema.js';

/** The skills that come with the tool: one job each, in the order a person meets them. */
export const SKILL_NAMES = ['optikit', 'optikit-video', 'optikit-icons'] as const;
type SkillName = (typeof SKILL_NAMES)[number];

/** Beside `src/` and `dist/`, in the clone and in the package alike. */
const SKILLS_DIR = join(import.meta.dirname, '..', '..', '..', 'skills');

/** The first line of a thin skill's body: how `--install` knows a folder is its own. */
export const THIN_MARK = '<!-- optikit: thin skill, written by optikit skill --install -->';

const isSkillName = (name: string): name is SkillName => (SKILL_NAMES as readonly string[]).includes(name);

const readSkill = (name: SkillName): Promise<string> => readFile(join(SKILLS_DIR, name, 'SKILL.md'), 'utf8');

/** The frontmatter of a skill, both `---` lines included. */
const frontmatterOf = (text: string): string => {
  const lines = text.split('\n');
  const end = lines.indexOf('---', 1);
  return lines[0] === '---' && end > 0 ? lines.slice(0, end + 1).join('\n') : '';
};

/** The description from the frontmatter, as one line. */
const descriptionOf = (text: string): string =>
  /^description: '((?:[^']|'')*)'$/m.exec(text)?.[1]?.replaceAll("''", "'") ?? '';

/**
 * A thin skill: the frontmatter of the full one, so the agent calls it for the same reasons, and a
 * body that sends it to the instructions of the installed version. A copy of the full text would
 * part from the tool at its next version; this cannot.
 */
const thinSkill = (name: SkillName, full: string): string =>
  [
    frontmatterOf(full),
    '',
    THIN_MARK,
    '',
    `# ${name}`,
    '',
    `The instructions of this skill come with the optikit you have installed, so they always match its version. Run \`npx --no -- optikit skill ${name}\` in a project that has optikit as a dev dependency, or \`optikit skill ${name}\` for a global install, and follow what it prints. Keep \`--no\`: it stops npx from downloading, and the bare name \`optikit\` on npm is someone else's package.`,
    '',
  ].join('\n');

/** What stands where a thin skill would go: nothing, our own thin skill, a link, or someone's skill. */
const installState = async (folder: string): Promise<'absent' | 'ours' | 'link' | 'foreign'> => {
  const stat = await lstat(folder).catch(() => null);
  if (stat === null) return 'absent';
  if (stat.isSymbolicLink()) return 'link';
  const text = await readFile(join(folder, 'SKILL.md'), 'utf8').catch(() => null);
  return text?.includes(THIN_MARK) ? 'ours' : 'foreign';
};

/** Write a thin skill of each into `target`, never over a link or a skill someone else wrote. */
const install = async (target: string): Promise<void> => {
  await mkdir(target, { recursive: true });
  let kept = 0;
  for (const name of SKILL_NAMES) {
    const folder = join(target, name);
    const state = await installState(folder);
    if (state === 'link') {
      logger.info(`– ${name}: ${folder} is a link already; it follows the files it points to. Left as it is`);
      continue;
    }
    if (state === 'foreign') {
      logger.error(`${name}: ${folder} holds a skill this command did not write. Left as it is; move it away to install`);
      kept += 1;
      continue;
    }
    await mkdir(folder, { recursive: true });
    await writeFile(join(folder, 'SKILL.md'), thinSkill(name, await readSkill(name)));
    logger.success(`${name}: ${join(folder, 'SKILL.md')}`);
  }
  if (kept > 0) throw new Error(`${kept} skill(s) left as they were, listed above.`);
};

/**
 * Run `skill`: with no name, list the skills; with a name, print its instructions as this version
 * has them; with `--install <dir>`, put a thin skill of each where an agent finds them.
 */
export const runSkill = async ({ name, install: target }: SkillConfig): Promise<void> => {
  if (target !== undefined) return install(target);

  if (name === undefined) {
    for (const skill of SKILL_NAMES) logger.info(`${skill}  ${descriptionOf(await readSkill(skill))}`);
    logger.info('');
    logger.info('optikit skill <name> prints the instructions of one; --install <folder of skills> puts all three where an agent finds them.');
    return;
  }
  if (!isSkillName(name)) throw new Error(`<name>: no skill ${name}. The skills are ${SKILL_NAMES.join(', ')}`);

  for (const line of (await readSkill(name)).replace(/\n$/, '').split('\n')) logger.info(line);
};

/** `skill` — the instructions for a coding agent, as this version has them. */
export const skillCommand: CliCommand = {
  name: 'skill',

  register(program: Program): void {
    program
      .command('skill [name]')
      .description('Print the instructions of a skill for your coding agent, or list them; --install puts thin skills where the agent finds them.')
      .option('--install <dir>', 'your agent\'s folder of skills, like ~/.claude/skills; a link or a skill someone else wrote is left as it is')
      .action(async (name: string | undefined, options: { install?: string }) => {
        await skillCommand.run({ ...(name === undefined ? {} : { name }), ...options });
      });
  },

  async run(raw: unknown): Promise<void> {
    await runSkill(skillSchema.parse(raw)); // runtime boundary: unknown → SkillConfig
  },
};
