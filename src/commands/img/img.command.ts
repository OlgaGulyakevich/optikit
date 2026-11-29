import { extname } from 'node:path';
import { describeInput } from '../../core/input.schema.js';
import type { Command as Program } from 'commander';
import type { CliCommand } from '../../core/command.js';
import { createTool } from '../../core/tool.factory.js';
import { assertNoFailures, runBatch } from '../../core/batch.js';
import { logger } from '../../core/logger.js';
import { collectInputs, prepareOutput, keepSmaller } from '../../core/file.service.js';
import { buildImageJobs, commonBaseDir } from '../../utils/naming.js';
import { WEB_NAMES_OPTION, assertNoWebNameCollisions, outputPath } from '../../utils/web-name.js';
import { imgSchema } from './img.schema.js';

/** `img` — optimize raster images to WebP, applying the @1x/@2x retina rules. */
export const imgCommand: CliCommand = {
  name: 'img',

  register(program: Program): void {
    program
      .command('img <input...>')
      .description('Optimize raster images to WebP, applying @1x/@2x retina rules.')
      .option('-o, --out <dir>', 'output directory (default: optimized)')
      .option('-q, --quality <n>', 'encoding quality 1–100 (default: 85); AVIF uses the equivalent on its own scale')
      .option('--avif', 'also emit AVIF variants')
      .option('--fast', 'AVIF: encode about twice as fast, photos 2–3% heavier')
      .option('--retina', 'treat plain images as @2x (emit @1x + @2x)')
      .option(...WEB_NAMES_OPTION)
      .action(async (input: string[], options: Record<string, unknown>) => {
        await imgCommand.run({ input, ...options });
      });
  },

  async run(raw: unknown): Promise<void> {
    const config = imgSchema.parse(raw); // runtime boundary: unknown → ImgConfig

    const files = await collectInputs(config.input, config.out);
    const base = commonBaseDir(files);
    if (config.webNames) assertNoWebNameCollisions(files, base);
    const jobs = buildImageJobs(files, {
      inputBase: base,
      outDir: config.out,
      quality: config.quality,
      avif: config.avif,
      fast: config.fast,
      retina: config.retina,
    }).map((job) => ({ ...job, output: outputPath(config.out, job.output, config.webNames) }));

    if (jobs.length === 0) {
      logger.warn(`No images found for "${describeInput(config.input)}".`);
      return;
    }

    const tool = createTool('sharp');
    // By source, not by job: a broken image should be reported once, not once per variant.
    const sources = [...new Set(jobs.map((job) => job.input))];
    const failed = await runBatch(sources, (source) => source, async (source) => {
      for (const job of jobs.filter(({ input }) => input === source)) {
        await prepareOutput(job.output, config.out, job.input);
        await tool.run(job);

        // keep-smaller only for same-format, same-size re-encodes (e.g. @2x png→png).
        const isReEncode =
          extname(job.output).toLowerCase() === extname(job.input).toLowerCase() &&
          job.scale === undefined &&
          job.resize === undefined;
        const keptOriginal = isReEncode && (await keepSmaller(job.input, job.output));
        logger.success(keptOriginal ? `${job.output} (kept original, it is smaller)` : job.output);
      }
    });
    assertNoFailures(failed, sources.length);

    logger.info(`Done: ${jobs.length} file(s) written to "${config.out}".`);
  },
};
