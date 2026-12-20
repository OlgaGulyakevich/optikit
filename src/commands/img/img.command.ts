import { dirname, extname, join, relative } from 'node:path';
import { describeInput } from '../../core/input.schema.js';
import type { Command as Program } from 'commander';
import type { CliCommand } from '../../core/command.js';
import { createTool } from '../../core/tool.factory.js';
import { assertNoFailures, runBatch } from '../../core/batch.js';
import { logger } from '../../core/logger.js';
import { collectNamed, prepareOutput, keepSmaller } from '../../core/file.service.js';
import { imageSize, isAnimated, type SharpFormat, type SharpJob } from '../../tools/sharp.tool.js';
import { srcsetOf } from '../../utils/image-size.js';
import {
  buildImageJobs,
  buildWidthJobs,
  commonBaseDir,
  pickForWidths,
  preferOriginals,
  widthStem,
} from '../../utils/naming.js';
import { toPosixPath } from '../../utils/posix-path.js';
import { WEB_NAMES_OPTION, assertNoWebNameCollisions, outputPath } from '../../utils/web-name.js';
import { imgSchema } from './img.schema.js';

const WEBP = /\.webp$/i;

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
      .option('--max <px>', 'longest side of the result in pixels; a smaller image is never enlarged')
      .option('--widths <list>', 'one file per width and a ready srcset, e.g. 800,1600,2400')
      .option(...WEB_NAMES_OPTION)
      .action(async (input: string[], options: Record<string, unknown>) => {
        await imgCommand.run({ input, ...options });
      });
  },

  async run(raw: unknown): Promise<void> {
    const config = imgSchema.parse(raw); // runtime boundary: unknown → ImgConfig

    // A WebP is a source only when it is named and a size is given: a folder often holds the results
    // of an earlier run, and encoding a WebP again at its own size only costs quality.
    const { files: found, leftOut } = await collectNamed([config.input].flat(), config.out, 'webp');
    const sized = config.max !== undefined || config.widths !== undefined;
    const unsized = sized ? [] : found.filter((file) => WEBP.test(file));
    const { files, skipped: copies } = preferOriginals(sized ? found : found.filter((file) => !WEBP.test(file)));

    const base = commonBaseDir([...found, ...leftOut]); // every file counts, so the folders under --out stay the same
    if (config.webNames) assertNoWebNameCollisions(files, base);
    const naming = {
      inputBase: base,
      outDir: config.out,
      quality: config.quality,
      avif: config.avif,
      fast: config.fast,
      retina: config.retina,
      ...(config.max === undefined ? {} : { maxSide: config.max }),
    };
    const planned = buildImageJobs(files, naming);

    const needSize =
      `${unsized.length} WebP left as is: img makes smaller copies of a WebP, so add --widths 800,1600 or --max 2400. ` +
      'At its own size it would only lose quality.';
    if (planned.length === 0) {
      if (unsized.length > 0) throw new Error(needSize);
      const hint =
        leftOut.length === 0 ? '' : ` It holds ${leftOut.length} WebP: to make smaller copies, name them ("photos/*.webp") and add --widths or --max.`;
      logger.warn(`No images found for "${describeInput(config.input)}".${hint}`);
      return;
    }
    if (unsized.length > 0) logger.warn(needSize);
    copies.forEach(({ file, original }) => logger.info(`${file}: skipped, ${original} is the original of the same picture.`));

    const tool = createTool('sharp');
    let written = 0;
    /** Run one job; returns the path it wrote. */
    const write = async (job: SharpJob): Promise<string> => {
      const output = outputPath(config.out, job.output, config.webNames);
      await prepareOutput(output, config.out, job.input);
      const { preserveOutput } = await tool.run({ ...job, output });

      // keep-smaller only for a re-encode in the same format and size (e.g. @2x png→png).
      const isReEncode = extname(output).toLowerCase() === extname(job.input).toLowerCase() && !preserveOutput;
      const keptOriginal = isReEncode && (await keepSmaller(job.input, output));
      logger.success(keptOriginal ? `${output} (kept original, it is smaller)` : output);
      written += 1;
      return output;
    };

    const nameOf = (input: string) =>
      outputPath(config.out, join(config.out, relative(base, dirname(input)), `${widthStem(input)}.webp`), config.webNames);

    // By source, not by job: a broken image should be reported once, not once per variant.
    const all = [...new Set(planned.map((job) => job.input))];
    const { sources, skipped } = config.widths === undefined ? { sources: all, skipped: [] } : pickForWidths(all, nameOf);
    skipped.forEach(({ file, larger }) => logger.info(`${file}: skipped, ${larger} is the larger copy of the same picture.`));
    const failed = await runBatch(sources, (source) => source, async (source) => {
      if (WEBP.test(source) && (await isAnimated(source))) {
        throw new Error('an animated WebP: img would keep only its first frame, so it was not written');
      }
      if (config.widths === undefined) {
        for (const job of planned.filter(({ input }) => input === source)) await write(job);
        return;
      }

      const done: { path: string; width: number; format: SharpFormat }[] = [];
      for (const job of buildWidthJobs(source, await imageSize(source), config.widths, naming)) {
        const path = toPosixPath(relative(config.out, await write(job)));
        done.push({ path, width: job.resize.width, format: job.format });
      }
      // AVIF first: the order the browser has to meet them in inside <picture>.
      for (const format of config.avif ? (['avif', 'webp'] as const) : (['webp'] as const)) {
        logger.info(`  ${format} srcset="${srcsetOf(done.filter((file) => file.format === format))}"`);
      }
    });
    if (config.widths !== undefined && failed < sources.length) {
      logger.info('In srcset, put the address of your folder before each name, and add sizes: how wide the page shows the image.');
    }
    assertNoFailures(failed, sources.length);

    logger.info(`Done: ${written} file(s) written to "${config.out}".`);
  },
};
