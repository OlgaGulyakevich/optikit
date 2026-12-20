import { stat } from 'node:fs/promises';
import { basename, dirname, extname, join, relative } from 'node:path';
import type { FfmpegJob } from '../../tools/ffmpeg.tool.js';
import { createTool } from '../../core/tool.factory.js';
import { assertNoFailures, runBatch } from '../../core/batch.js';
import { describeShrink } from '../../utils/file-size.js';
import { logger } from '../../core/logger.js';
import { collectInputs, prepareOutput } from '../../core/file.service.js';
import { commonBaseDir } from '../../utils/naming.js';
import { assertNoWebNameCollisions, outputPath } from '../../utils/web-name.js';
import type { ResolvedVideo } from './resolve-preset.js';

/** Accepted input video extensions (output is always mp4). */
// GIF too: an animation belongs in a <video>, where it is many times lighter and can be paused.
const VIDEO = /\.(mp4|mov|m4v|webm|mkv|avi|gif)$/i;

/**
 * Glob `input` (file / dir / pattern) and keep only video files. The AV1 copy that `--av1` wrote
 * beside a clip (`hero.av1.mp4` by `hero.mp4`) is left out: it is that clip already, and on a
 * second run it would be encoded again and take its sibling's place. Alone, it is a clip like any.
 */
export const collectVideos = async (input: string | readonly string[], outDir?: string): Promise<string[]> => {
  const videos = (await collectInputs(input, outDir)).filter((file) => VIDEO.test(file));
  const stems = new Set(videos.map((file) => file.replace(VIDEO, '')));
  return videos.filter((file) => !/\.av1\.mp4$/i.test(file) || !stems.has(file.replace(/\.av1\.mp4$/i, '')));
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
