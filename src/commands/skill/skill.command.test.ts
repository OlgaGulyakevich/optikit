import { mkdir, mkdtemp, readFile, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { THIN_MARK, runSkill } from './skill.command.js';

const SKILLS = join(import.meta.dirname, '..', '..', '..', 'skills');

let dir: string;
let out: string[];
let err: string[];

beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), 'optikit-skill-'));
  out = [];
  err = [];
  vi.spyOn(console, 'log').mockImplementation((line: string) => out.push(line));
  vi.spyOn(console, 'warn').mockImplementation((line: string) => err.push(line));
  vi.spyOn(console, 'error').mockImplementation((line: string) => err.push(line));
});

afterEach(async () => {
  vi.restoreAllMocks();
  await rm(dir, { recursive: true, force: true });
});

describe('optikit skill', () => {
  it('lists both skills, each with its description', async () => {
    await runSkill({});

    expect(out.slice(0, 2).map((line) => line.split('  ')[0])).toEqual(['optikit', 'optikit-icons']);
    expect(out[0]).toMatch(/^optikit {2}Prepare images, video/);
  });

  it('prints the instructions of one skill as this version has them', async () => {
    const file = await readFile(join(SKILLS, 'optikit-icons', 'SKILL.md'), 'utf8');

    await runSkill({ name: 'optikit-icons' });

    expect(`${out.join('\n')}\n`).toBe(file);
  });

  it('names a skill it does not have, with the ones it has', async () => {
    await expect(runSkill({ name: 'optikit-video' })).rejects.toThrow(
      '<name>: no skill optikit-video. The skills are optikit, optikit-icons',
    );
  });

  it('installs a thin skill of each: the same frontmatter, a body that sends the agent to the installed version', async () => {
    await runSkill({ install: dir });

    const thin = await readFile(join(dir, 'optikit', 'SKILL.md'), 'utf8');
    const full = await readFile(join(SKILLS, 'optikit', 'SKILL.md'), 'utf8');
    const frontmatter = full.slice(0, full.indexOf('---', 3) + 3);
    expect(thin.startsWith(frontmatter)).toBe(true);
    expect(thin).toContain(THIN_MARK);
    expect(thin).toContain('Run `optikit skill optikit`');
    expect(thin.length).toBeLessThan(full.length / 3);
    expect(await readFile(join(dir, 'optikit-icons', 'SKILL.md'), 'utf8')).toContain('Run `optikit skill optikit-icons`');
  });

  it('writes over its own thin skill, so a second install updates it', async () => {
    await runSkill({ install: dir });
    await writeFile(join(dir, 'optikit', 'SKILL.md'), `${THIN_MARK}\nold`);

    await runSkill({ install: dir });

    expect(await readFile(join(dir, 'optikit', 'SKILL.md'), 'utf8')).toContain('Run `optikit skill optikit`');
  });

  it("leaves a skill it did not write alone, installs the rest and fails at the end", async () => {
    await mkdir(join(dir, 'optikit'));
    const someoneElse = '---\nname: optikit\n---\nmy own notes';
    await writeFile(join(dir, 'optikit', 'SKILL.md'), someoneElse);

    await expect(runSkill({ install: dir })).rejects.toThrow('1 skill(s) left as they were');

    expect(await readFile(join(dir, 'optikit', 'SKILL.md'), 'utf8')).toBe(someoneElse);
    expect(await readFile(join(dir, 'optikit-icons', 'SKILL.md'), 'utf8')).toContain(THIN_MARK);
    expect(err.join('\n')).toContain('did not write');
  });

  it('leaves a link alone: it already follows the files it points to', async () => {
    await symlink(join(SKILLS, 'optikit'), join(dir, 'optikit'));

    await runSkill({ install: dir });

    expect(out.join('\n')).toContain('is a link already');
    expect(await readFile(join(dir, 'optikit', 'SKILL.md'), 'utf8')).not.toContain(THIN_MARK);
  });
});
