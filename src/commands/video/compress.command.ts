import { rename, stat } from 'node:fs/promises';
import { describeInput } from '../../core/input.schema.js';
import { basename, dirname, extname, join, relative } from 'node:path';
import type { Command as Program } from 'commander';
import type { FfmpegJob } from '../../tools/ffmpeg.tool.js';
import { AV1_CRF, assertAv1Encoder, probeAv1, probeDuration } from '../../tools/ffmpeg.tool.js';
import { assertNoFailures, runBatch } from '../../core/batch.js';
import { av1Codecs, av1Name, sourcePair } from '../../utils/av1-source.js';
import { describeShrink, formatBytes } from '../../utils/file-size.js';
import { createTool } from '../../core/tool.factory.js';
import { logger } from '../../core/logger.js';
import { deleteFileIfExists, prepareOutput } from '../../core/file.service.js';
import { commonBaseDir } from '../../utils/naming.js';
import { toPosixPath } from '../../utils/posix-path.js';
import { parseSize } from '../../utils/parse-size.js';
import { calcVideoBitrate } from '../../utils/calc-bitrate.js';
import { resolveVideoConfig, type ResolvedVideo } from './resolve-preset.js';
import { WEB_NAMES_OPTION, assertNoWebNameCollisions, outputPath } from '../../utils/web-name.js';
import { compressSchema } from './video.schema.js';
import { collectVideos, splitAv1Copies, transcodeVideos } from './transcode.js';

/** Default web ceiling when neither a preset nor --max-width is given (1080p). */
const WEB_MAX_SIDE = 1920;

/**
 * Write an AV1 copy beside a finished H.264 file and print the `<source>` pair. It is encoded under
 * a name of its own and takes the final one only when it is whole and lighter: a failed run leaves
 * no broken file, and a copy that is no lighter would only add a second download to look after.
 * The copy of an earlier run goes first. The H.264 file beside it is new by now, and a page that
 * lists AV1 first would go on showing the earlier clip.
 */
const addAv1 = async (
  { input, output, size }: { input: string; output: string; size: number },
  resolved: ResolvedVideo,
  outDir: string,
): Promise<void> => {
  const av1 = av1Name(output);
  const partial = av1.replace(/\.mp4$/, '.partial.mp4');
  await prepareOutput(av1, outDir, input);
  await prepareOutput(partial, outDir, input);
  await deleteFileIfExists(av1);
  try {
    await createTool('ffmpeg').run({
      input,
      output: partial,
      codec: 'av1',
      crf: AV1_CRF,
      mute: resolved.mute,
      ...(resolved.ceiling === undefined ? {} : { ceiling: resolved.ceiling }),
    });
    const av1Size = (await stat(partial)).size;
    if (av1Size >= size) {
      logger.info(`  AV1 came out no lighter (${formatBytes(av1Size)}), so the H.264 file stays alone.`);
      return;
    }
    const codecs = av1Codecs(await probeAv1(partial));
    await rename(partial, av1);
    logger.success(`${av1} (AV1, ${describeShrink(size, av1Size)} than H.264)`);
    logger.info(`  In the page, AV1 first:\n${sourcePair(toPosixPath(relative(outDir, output)), codecs)}`);
  } finally {
    await deleteFileIfExists(partial);
  }
};

/** Run `compress`: CRF by default, or 2-pass to a hard size budget with `--max`. */
export const runCompress = async (raw: unknown): Promise<void> => {
  const config = compressSchema.parse(raw); // runtime boundary: unknown → CompressConfig
  const resolved = resolveVideoConfig(config, { crf: 28, maxSide: WEB_MAX_SIDE });

  const found = await collectVideos(config.input, config.out);
  // With --av1 even a copy named by `*.mp4` stays out: its place is taken by the copy made now.
  const files = config.av1 ? splitAv1Copies(found).clips : found;
  if (files.length === 0) {
    logger.warn(`No videos found for "${describeInput(config.input)}".`);
    return;
  }

  // Quality mode (default): single-pass CRF.
  if (config.max === undefined) {
    if (config.av1) await assertAv1Encoder();
    await transcodeVideos(
      files,
      resolved,
      config.out,
      config.webNames,
      config.av1 ? (written) => addAv1(written, resolved, config.out) : undefined,
    );
    logger.info(`Done: ${files.length} video(s) compressed to "${config.out}".`);
    return;
  }

  // Target-size mode: derive a bitrate per file (size ≈ bitrate × duration), 2-pass.
  const targetBytes = parseSize(config.max);
  const audioBitrate = resolved.mute ? 0 : 128_000;
  const base = commonBaseDir(files);
  if (config.webNames) assertNoWebNameCollisions(files, base);
  const tool = createTool('ffmpeg');

  const failed = await runBatch(files, (input) => input, async (input) => {
    const durationSeconds = await probeDuration(input);
    const videoBitrate = calcVideoBitrate({ targetBytes, durationSeconds, audioBitrate });
    const output = outputPath(
      config.out,
      join(config.out, relative(base, dirname(input)), `${basename(input, extname(input))}.mp4`),
      config.webNames,
    );
    const job: FfmpegJob = {
      input,
      output,
      videoBitrate,
      mute: resolved.mute,
      ...(resolved.ceiling === undefined ? {} : { ceiling: resolved.ceiling }),
    };

    await prepareOutput(output, config.out, input);
    await tool.run(job);
    const [before, after] = await Promise.all([stat(input), stat(output)]);
    logger.success(`${output} (${describeShrink(before.size, after.size)})`);
  });
  assertNoFailures(failed, files.length);

  logger.info(`Done: ${files.length} video(s) compressed to "${config.out}" (target ≤ ${config.max}).`);
};

/** Attach the `compress` subcommand to the `video` parent command. */
export const registerCompress = (video: Program): void => {
  video
    .command('compress <input...>')
    .description('Compress video to web mp4 (≤1080p by default; --max for a size budget).')
    .option('--preset <name>', 'resolution ceiling: mobile (≤1280/720p) | desktop (≤1920/1080p)')
    .option('--crf <n>', 'quality 0–51, lower = better (default: 28; ignored with --max)')
    .option('--max <size>', 'hard size budget, e.g. 8mb (2-pass bitrate)')
    .option('--max-width <px>', 'cap output width (overrides preset/default)')
    .option('--av1', 'also write a lighter AV1 file beside the H.264 one, and print the <source> pair')
    .option('--mute', 'drop the audio track')
    .option(...WEB_NAMES_OPTION)
    .option('-o, --out <dir>', 'output directory (default: optimized)')
    .action(async (input: string[], options: Record<string, unknown>) => {
      await runCompress({ input, ...options });
    });
};
