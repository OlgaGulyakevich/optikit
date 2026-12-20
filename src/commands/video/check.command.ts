import type { Command as Program } from 'commander';
import { describeInput } from '../../core/input.schema.js';
import { failGate } from '../../core/defects.js';
import { logger } from '../../core/logger.js';
import { collectInputs } from '../../core/file.service.js';
import { nextStep } from '../../utils/next-step.js';
import { checkSchema } from './video.schema.js';
import { MP4_FAMILY, checkFaststart, describeFailure } from './read-atoms.js';

/**
 * Run `check`: verify every video is faststart. Writes nothing. Exits 2 when a file
 * fails and 1 when nothing was found or a file could not be read, so a build or CI
 * step can refuse a clip that would show a loading spinner on first play.
 */
export const runCheck = async (raw: unknown): Promise<void> => {
  const config = checkSchema.parse(raw); // runtime boundary: unknown → CheckConfig

  const files = (await collectInputs(config.input)).filter((file) => MP4_FAMILY.test(file));
  // Not a warning: a typo in a build script must not switch this guard off.
  if (files.length === 0) {
    throw new Error(`No mp4/m4v/mov files found for "${describeInput(config.input)}", so nothing was checked.`);
  }

  const failed: string[] = [];
  let unread = 0;
  for (const file of files) {
    let verdict;
    try {
      verdict = await checkFaststart(file);
    } catch (error) {
      unread += 1;
      logger.error(`${file}: could not be read (${error instanceof Error ? error.message : String(error)})`);
      continue;
    }
    if (verdict.status.ok) {
      logger.success(`${file}: faststart`);
      continue;
    }
    failed.push(file);
    logger.error(`${file}: ${describeFailure(verdict.status, verdict.fileSize)}`);
  }

  if (failed.length === 0 && unread === 0) {
    logger.info(`All ${files.length} video(s) are faststart.`);
    return;
  }
  failGate({
    ...(failed.length > 0 ? { summary: `${failed.length} of ${files.length} video(s) are not faststart.` } : {}),
    next: failed.length > 0 ? [nextStep('faststart', failed, [config.input].flat())] : [],
    unread,
  });
};

/** Attach the `check` subcommand to the `video` parent command. */
export const registerCheck = (video: Program): void => {
  video
    .command('check <input...>')
    .description('Check that videos are faststart (index before data); exits 2 if one is not, 1 if it could not check.')
    .action(async (input: string) => {
      await runCheck({ input });
    });
};
