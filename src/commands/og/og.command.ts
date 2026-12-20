import { readFile, stat } from 'node:fs/promises';
import { describeInput } from '../../core/input.schema.js';
import type { Command as Program } from 'commander';
import type { CliCommand } from '../../core/command.js';
import { createTool } from '../../core/tool.factory.js';
import { assertNoFailures, runBatch } from '../../core/batch.js';
import { logger } from '../../core/logger.js';
import { collectInputs, prepareOutput } from '../../core/file.service.js';
import { imageSize } from '../../tools/sharp.tool.js';
import { buildOgJobs, commonBaseDir } from '../../utils/naming.js';
import { drawingWarnings } from '../../utils/svg-drawable.js';
import { WEB_NAMES_OPTION, assertNoWebNameCollisions, outputPath } from '../../utils/web-name.js';
import { ogSchema } from './og.schema.js';

const SVG = /\.svg$/i;

/** An input that asks for SVGs by its ending: `cover.svg`, `*.svg`, `*.{svg,png}`. A folder named `svg-icons` does not. */
const ASKS_FOR_SVG = /\.(?:svg|\{(?:[^{}/]*,)?svg(?:,[^{}/]*)?\})$/i;

/** Share of the picture a crop may cut before the person hears about it. */
const CROP_WORTH_NAMING = 0.01;

/**
 * Photos from anywhere, an SVG only when it is named: as a file, or by a pattern that ends in svg. A
 * folder of photos usually holds icons too, and no one wants a preview of each.
 */
const collectCovers = async (inputs: readonly string[], outDir: string): Promise<string[]> => {
  const found = await Promise.all(
    inputs.map(async (input) => {
      const files = await collectInputs(input, outDir);
      const folder = (await stat(input).catch(() => undefined))?.isDirectory() === true;
      return !folder && ASKS_FOR_SVG.test(input) ? files : files.filter((file) => !SVG.test(file));
    }),
  );
  return [...new Set(found.flat())].sort();
};

/** Say what will be missing from a drawn cover: what the engine leaves out, and what the crop cuts. */
const warnAboutDrawing = async (input: string, target: { width: number; height: number }): Promise<void> => {
  drawingWarnings(await readFile(input, 'utf8')).forEach((warning) => logger.warn(`${input}: ${warning}.`));

  const { width, height } = await imageSize(input);
  const ratio = width / height / (target.width / target.height);
  if (1 - Math.min(ratio, 1 / ratio) > CROP_WORTH_NAMING) {
    logger.warn(
      `${input}: ${width}×${height} does not fit ${target.width}×${target.height} without a crop. ` +
        'Pass --size to keep the whole cover, such as --size 1280x640 for GitHub.',
    );
  }
};

/** `og` — a photo or a drawn cover → the 1200×630 image link previews show (*-og.jpg, *-og.png). */
export const ogCommand: CliCommand = {
  name: 'og',

  register(program: Program): void {
    program
      .command('og <input...>')
      .description('A photo or an SVG cover → a 1200×630 image for link previews (*-og.jpg, *-og.png).')
      .option('--size <WxH>', 'another size, e.g. 1280x640 for GitHub (default: 1200x630)')
      .option('-o, --out <dir>', 'output directory (default: optimized)')
      .option('-q, --quality <n>', 'JPEG quality 1–100 (default: 80)')
      .option(...WEB_NAMES_OPTION)
      .action(async (input: string[], options: Record<string, unknown>) => {
        await ogCommand.run({ input, ...options });
      });
  },

  async run(raw: unknown): Promise<void> {
    const config = ogSchema.parse(raw); // runtime boundary: unknown → OgConfig

    const files = await collectCovers([config.input].flat(), config.out);
    const base = commonBaseDir(files);
    if (config.webNames) assertNoWebNameCollisions(files, base);
    const jobs = buildOgJobs(files, {
      inputBase: base,
      outDir: config.out,
      quality: config.quality,
      size: config.size,
    }).map((job) => ({ ...job, output: outputPath(config.out, job.output, config.webNames) }));

    if (jobs.length === 0) {
      logger.warn(`No images found for "${describeInput(config.input)}".`);
      return;
    }

    const tool = createTool('sharp');
    const failed = await runBatch(jobs, (job) => job.input, async (job) => {
      await prepareOutput(job.output, config.out, job.input);
      if (SVG.test(job.input)) await warnAboutDrawing(job.input, config.size);
      await tool.run(job);
      logger.success(job.output);
    });
    assertNoFailures(failed, jobs.length);

    logger.info(`Done: ${jobs.length} og-image(s) written to "${config.out}".`);
  },
};
