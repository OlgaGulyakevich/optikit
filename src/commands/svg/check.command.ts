import { readFile } from 'node:fs/promises';
import type { Command as Program } from 'commander';
import { describeInput } from '../../core/input.schema.js';
import { logger } from '../../core/logger.js';
import { collectInputs } from '../../core/file.service.js';
import { UNNAMED_PROBLEM, checkSvgA11y } from '../../utils/svg-a11y.js';
import { svgCheckSchema } from './svg.schema.js';

/**
 * Run `svg check`: no ARIA reference points nowhere, a name comes with `role="img"` and
 * `role="img"` with a name. With `--require-name`, every SVG must also be named or marked
 * decorative. Writes nothing. Exits non-zero when a file fails or nothing was found, so a build
 * or CI step can refuse an SVG a screen reader would skip or read as "image".
 */
export const runSvgCheck = async (raw: unknown): Promise<void> => {
  const config = svgCheckSchema.parse(raw); // runtime boundary: unknown → SvgCheckConfig

  const files = (await collectInputs(config.input)).filter((file) => file.toLowerCase().endsWith('.svg'));
  // Not a warning: a typo in a build script must not switch this guard off.
  if (files.length === 0) {
    throw new Error(`No SVG files found for "${describeInput(config.input)}", so nothing was checked.`);
  }

  let failed = 0;
  let unnamed = 0;
  for (const file of files) {
    let result;
    try {
      result = checkSvgA11y(await readFile(file, 'utf8'));
    } catch (error) {
      failed += 1;
      logger.error(`${file}: not valid SVG (${error instanceof Error ? error.message.replace(/^<input>:/, '') : String(error)})`);
      continue;
    }
    if (result.status === 'failed') {
      failed += 1;
      result.problems.forEach((problem) => logger.error(`${file}: ${problem}`));
      continue;
    }
    if (result.status === 'unnamed') {
      if (config.requireName) {
        failed += 1;
        logger.error(`${file}: ${UNNAMED_PROBLEM}`);
        continue;
      }
      unnamed += 1;
    }
    logger.success(`${file}: ${result.status === 'unnamed' ? 'no name of its own' : result.status}`);
  }

  if (unnamed > 0) {
    logger.info(
      `${unnamed} SVG(s) have no name of their own: name them (aria-label) or hide them (aria-hidden="true") where they are used. Pass --require-name to fail them instead.`,
    );
  }
  if (failed === 0) {
    logger.info(`${files.length} SVG(s) checked, no defects.`);
    return;
  }
  // cli.ts turns this into `✖ …` plus exit code 1.
  throw new Error(`${failed} of ${files.length} SVG(s) failed, listed above.`);
};

/** Attach `check` under `svg`. */
export const registerSvgCheck = (svg: Program): void => {
  svg
    .command('check <input...>')
    .description('Check SVGs for broken ARIA references and a name without role="img" (or the reverse); exits 1 if any.')
    .option('--require-name', 'also fail an SVG that is neither named nor marked decorative (for files placed as is)')
    .action(async (input: string[], options: Record<string, unknown>) => {
      await runSvgCheck({ input, ...options });
    });
};
