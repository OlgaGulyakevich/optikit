import { basename, dirname, extname, join, relative } from 'node:path';
import { describeInput } from '../../core/input.schema.js';
import type { Command as Program } from 'commander';
import { extractFrame, probeDuration, sampleGrayFrames, type Ceiling } from '../../tools/ffmpeg.tool.js';
import { encodePlaceholder, saveContactSheet, saveWebp } from '../../tools/sharp.tool.js';
import { assertNoFailures, runBatch } from '../../core/batch.js';
import { logger } from '../../core/logger.js';
import { prepareOutput } from '../../core/file.service.js';
import { commonBaseDir } from '../../utils/naming.js';
import { WEB_NAMES_OPTION, assertNoWebNameCollisions, outputPath } from '../../utils/web-name.js';
import {
  formatTimecode,
  frameStats,
  pickBest,
  pickSpread,
  sampleTimes,
  sampleWindow,
  type FrameStats,
} from '../../utils/frame-score.js';
import {
  PLACEHOLDER_QUALITY,
  mergePlaceholders,
  placeholderKey,
  type PlaceholderFile,
} from '../../utils/placeholder.js';
import { PLACEHOLDER_FILE, readPlaceholders, writePlaceholders } from '../placeholder/placeholder-file.js';
import { posterSchema, type PosterConfig } from './video.schema.js';
import { collectVideos } from './transcode.js';

/** A poster sized like the clip compress writes: an explicit --max-width, else 1080p on the long side. */
const ceilingOf = (config: PosterConfig): Ceiling =>
  config.maxWidth === undefined ? { side: 'long', px: 1920 } : { side: 'width', px: config.maxWidth };

/** Frames sampled for automatic choice. */
const SAMPLES = 12;
/** Side frames are scored at — enough to tell blur from detail, cheap to scan. */
const SCORE_SIZE = 256;

/** Sample the clip in one decode pass and measure each frame. */
const scoreClip = async (input: string, duration: number, count: number): Promise<FrameStats[]> => {
  const times = sampleTimes(duration, count);
  const grays = await sampleGrayFrames(input, { ...sampleWindow(duration), count, size: SCORE_SIZE });
  return grays.flatMap((gray, i) => {
    const time = times[i];
    return time === undefined ? [] : [frameStats(gray, SCORE_SIZE, SCORE_SIZE, time)];
  });
};

/** The entry for a saved poster, or nothing when `--placeholder` is off. */
const placeholderEntry = async (image: Buffer, poster: string, config: PosterConfig): Promise<PlaceholderFile> => {
  if (!config.placeholder) return {};
  const { placeholderWidth: width } = config;
  const entry = await encodePlaceholder(image, {
    ceiling: ceilingOf(config),
    quality: PLACEHOLDER_QUALITY,
    ...(width === undefined ? {} : { width }),
  });
  return { [placeholderKey(config.out, poster)]: entry };
};

/**
 * One file: a poster at `--at`, the best frame, or N candidates + a contact sheet.
 * Returns the placeholder entries for what was saved.
 */
const makePosters = async (input: string, base: string, config: PosterConfig): Promise<PlaceholderFile> => {
  const stem = basename(input, extname(input));
  const dir = join(config.out, relative(base, dirname(input)));
  const target = (suffix: string) => outputPath(config.out, join(dir, `${stem}${suffix}`), config.webNames);
  /** The path for `suffix`, with its folder made and no link in the way. */
  const prepared = async (suffix: string) => {
    const path = target(suffix);
    await prepareOutput(path, config.out, input);
    return path;
  };
  const encode = { ceiling: ceilingOf(config), quality: config.quality };

  const duration = await probeDuration(input);

  if (config.at !== undefined) {
    if (config.at >= duration) {
      throw new Error(`${input}: --at ${formatTimecode(config.at)} is past the end (${formatTimecode(duration)}).`);
    }
    const output = await prepared('-poster.webp');
    const frame = await extractFrame(input, config.at);
    const size = await saveWebp(frame, output, encode);
    logger.success(`${output} (${size.width}×${size.height}, frame at ${formatTimecode(config.at)})`);
    return placeholderEntry(frame, output, config);
  }

  if (config.candidates === undefined) {
    const best = pickBest(await scoreClip(input, duration, SAMPLES));
    if (!best) throw new Error(`${input}: no frame could be read.`);
    const output = await prepared('-poster.webp');
    const frame = await extractFrame(input, best.time);
    const size = await saveWebp(frame, output, encode);
    logger.success(
      `${output} (${size.width}×${size.height}, frame at ${formatTimecode(best.time)}, the sharpest well-exposed one)`,
    );
    return placeholderEntry(frame, output, config);
  }

  const frames = await scoreClip(input, duration, Math.max(SAMPLES, config.candidates * 3));
  const tiles: { image: Buffer; label: string }[] = [];

  for (const [i, frame] of pickSpread(frames, config.candidates).entries()) {
    const image = await extractFrame(input, frame.time);
    const output = await prepared(`-poster-${i + 1}.webp`);
    await saveWebp(image, output, encode);
    tiles.push({ image, label: `${i + 1} · ${formatTimecode(frame.time)}` });
    logger.success(`${output} (${formatTimecode(frame.time)})`);
  }

  const sheet = await prepared('-posters.jpg');
  await saveContactSheet(tiles, sheet, { columns: 3, tileWidth: 360 });
  logger.info(
    `Contact sheet: ${sheet}. Keep the one you like and rename it to ${basename(target('-poster.webp'))}, or re-run with --at <time>; then delete the other candidates.`,
  );
  return {};
};

/**
 * Run `poster`: a still frame per video for `<video poster>`. Without it the
 * page shows an empty box until the first frame decodes; with a poster of the
 * same aspect ratio the space is filled — and held — from the first paint.
 */
export const runPoster = async (raw: unknown): Promise<void> => {
  const config = posterSchema.parse(raw); // runtime boundary: unknown → PosterConfig

  const files = await collectVideos(config.input, config.out);
  if (files.length === 0) {
    logger.warn(`No videos found for "${describeInput(config.input)}".`);
    return;
  }

  const base = commonBaseDir(files);
  if (config.webNames) assertNoWebNameCollisions(files, base);

  // Read before any encoding: a file that is not ours should stop the run, not end it.
  let placeholders = config.placeholder ? await readPlaceholders(config.out) : {};

  const failed = await runBatch(files, (input) => input, async (input) => {
    placeholders = mergePlaceholders(placeholders, await makePosters(input, base, config));
  });

  // Written before the failure is reported, so the clips that worked keep their entries.
  if (config.placeholder && failed < files.length) await writePlaceholders(config.out, placeholders);
  assertNoFailures(failed, files.length);

  logger.info(`Done: poster(s) for ${files.length} video(s) in "${config.out}".`);
};

/** Attach the `poster` subcommand to the `video` parent command. */
export const registerPoster = (video: Program): void => {
  video
    .command('poster <input...>')
    .description('Pick a poster frame (sharp, well-exposed) and save it as WebP.')
    .option('--at <time>', 'use the frame at this time: 4.2 | 00:04.2 | 00:00:04.2')
    .option('--candidates <n>', 'save n good frames from across the clip + a contact sheet (2–12)')
    .option('--max-width <px>', 'cap poster width (default: the long side at 1920, as compress)')
    .option('-q, --quality <n>', 'WebP quality 1–100 (default: 80)')
    .option('--placeholder', `also write ${PLACEHOLDER_FILE}: an inline image and aspect ratio per poster`)
    .option('--placeholder-width <px>', 'placeholder width 8–512 (default: an eighth of the poster)')
    .option('-o, --out <dir>', 'output directory (default: optimized)')
    .option(...WEB_NAMES_OPTION)
    .action(async (input: string[], options: Record<string, unknown>) => {
      await runPoster({ input, ...options });
    });
};
