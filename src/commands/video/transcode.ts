import { stat } from 'node:fs/promises';
import { basename, dirname, extname, join, normalize, relative } from 'node:path';
import type { FfmpegJob } from '../../tools/ffmpeg.tool.js';
import { createTool } from '../../core/tool.factory.js';
import { assertNoFailures, runBatch } from '../../core/batch.js';
import { describeShrink } from '../../utils/file-size.js';
import { logger } from '../../core/logger.js';
import { collectInputs, prepareOutput } from '../../core/file.service.js';
import { commonBaseDir } from '../../utils/naming.js';
import { toPosixPath } from '../../utils/posix-path.js';
import { assertNoWebNameCollisions, outputPath } from '../../utils/web-name.js';
import type { ResolvedVideo } from './resolve-preset.js';

/** Accepted input video extensions (output is always mp4). */
// GIF too: an animation belongs in a <video>, where it is many times lighter and can be paused.
const VIDEO = /\.(mp4|mov|m4v|webm|mkv|avi|gif)$/i;

const AV1_COPY = /\.av1\.mp4$/i;

/**
 * Take out the AV1 copies that `--av1` wrote beside a clip in the list (`hero.av1.mp4` by
 * `hero.mp4`): each is that clip already. Alone, such a file is a clip like any other.
 */
export const splitAv1Copies = (files: readonly string[]): { clips: string[]; copies: string[] } => {
  const stems = new Set(files.map((file) => file.replace(VIDEO, '')));
  const isCopy = (file: string) => AV1_COPY.test(file) && stems.has(file.replace(AV1_COPY, ''));
  return { clips: files.filter((file) => !isCopy(file)), copies: files.filter(isCopy) };
};

/**
 * Glob `input` (file / dir / pattern) and keep only video files. An AV1 copy found in a folder is
 * left out, and said so; one named directly is taken, as any named file is.
 */
export const collectVideos = async (input: string | readonly string[], outDir?: string): Promise<string[]> => {
  const videos = (await collectInputs(input, outDir)).filter((file) => VIDEO.test(file));
  const named = new Set([input].flat().map((one) => toPosixPath(normalize(one))));
  const left = splitAv1Copies(videos).copies.filter((file) => !named.has(file));
  left.forEach((file) => logger.info(`${file}: skipped, it is the AV1 copy of the clip beside it.`));
  return videos.filter((file) => !left.includes(file));
};

/**
 * Transcode each file to web mp4 under `outDir`, mirroring the input structure.
 * Shared by `convert` and `compress`.
 */
export const transcodeVideos = async (
  files: readonly string[],
  resolved: ResolvedVideo,
  outDir: string,
  webNames: boolean,
  onWritten?: (written: { input: string; output: string; size: number }) => Promise<void>,
): Promise<void> => {
  const base = commonBaseDir(files);
  if (webNames) assertNoWebNameCollisions(files, base);
  const tool = createTool('ffmpeg');

  const failed = await runBatch(files, (input) => input, async (input) => {
    const output = outputPath(
      outDir,
      join(outDir, relative(base, dirname(input)), `${basename(input, extname(input))}.mp4`),
      webNames,
    );
    const job: FfmpegJob = {
      input,
      output,
      crf: resolved.crf,
      mute: resolved.mute,
      ...(resolved.ceiling === undefined ? {} : { ceiling: resolved.ceiling }),
    };

    await prepareOutput(output, outDir, input);
    await tool.run(job);
    const [before, after] = await Promise.all([stat(input), stat(output)]);
    logger.success(`${output} (${describeShrink(before.size, after.size)})`);
    await onWritten?.({ input, output, size: after.size });
  });
  assertNoFailures(failed, files.length);
};
