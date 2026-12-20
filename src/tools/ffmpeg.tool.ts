import { spawn } from 'node:child_process';
import { accessSync, constants, statSync } from 'node:fs';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { extname, join, posix, resolve, win32 } from 'node:path';
import { z } from 'zod';
import type { Tool, ToolResult } from '../core/tool.js';

/**
 * Where `name` lives on PATH, or nothing. Only absolute entries count. A relative one points into
 * the folder being processed, and so does the working folder, which spawn on Windows searches
 * before PATH: a cloned repository could ship its own ffmpeg.exe.
 */
export const findOnPath = (
  name: string,
  env: { path: string; platform: NodeJS.Platform; isFile: (path: string) => boolean },
): string | undefined => {
  const windows = env.platform === 'win32';
  const paths = windows ? win32 : posix;
  const file = windows ? `${name}.exe` : name;
  for (const entry of env.path.split(windows ? ';' : ':')) {
    const dir = entry.replace(/^"(.*)"$/, '$1');
    if (!paths.isAbsolute(dir)) continue;
    const candidate = paths.join(dir, file);
    if (env.isFile(candidate)) return candidate;
  }
  return undefined;
};

const isExecutable = (path: string): boolean => {
  try {
    accessSync(path, constants.X_OK);
    return statSync(path).isFile();
  } catch {
    return false;
  }
};

const found = new Map<string, string>();

/** The absolute path of ffmpeg or ffprobe, looked up once. */
const binary = (name: 'ffmpeg' | 'ffprobe'): string => {
  const known = found.get(name);
  if (known !== undefined) return known;
  const path = findOnPath(name, { path: process.env.PATH ?? '', platform: process.platform, isFile: isExecutable });
  if (path === undefined) throw new Error(`${name} was not found on PATH. Install ffmpeg (https://ffmpeg.org) and try again.`);
  found.set(name, path);
  return path;
};

/** Start ffmpeg or ffprobe with stdin closed: a `pipe:` input would otherwise wait on it for ever. */
const spawnMedia = (name: 'ffmpeg' | 'ffprobe', args: string[]) =>
  spawn(binary(name), args, { stdio: ['ignore', 'pipe', 'pipe'] });

/**
 * The demuxer for each extension optikit reads. ffmpeg picks one from the content, so a
 * `clip.mp4` that holds an HLS playlist or a concat list would be followed to the files it names;
 * older builds detect HLS by content. With the demuxer pinned, such a file fails to open.
 */
const DEMUXER: Record<string, string> = {
  '.mp4': 'mov',
  '.m4v': 'mov',
  '.mov': 'mov',
  '.webm': 'matroska',
  '.mkv': 'matroska',
  '.avi': 'avi',
  '.gif': 'gif',
};

/**
 * The input of an ffmpeg or ffprobe call. ffmpeg reads a leading `scheme:` as a protocol, and a
 * name from someone else's tree can start with one (`file:`, `http:`, `concat:`). An absolute path
 * cannot, the whitelist keeps the input to plain files, and the demuxer follows the extension.
 */
export const inputArgs = (path: string): string[] => {
  const demuxer = DEMUXER[extname(path).toLowerCase()];
  if (demuxer === undefined) throw new Error(`${path}: not a video optikit reads (mp4, mov, m4v, webm, mkv, avi, gif).`);
  return ['-protocol_whitelist', 'file', '-f', demuxer, '-i', resolve(path)];
};

/**
 * A resolution ceiling. `width` caps the width (an explicit `--max-width`); `long` caps the
 * longer side, so a vertical clip gets the same "1080p" as a wide one: 1080×1920, not 1920×3640.
 */
export type Ceiling = { side: 'width'; px: number } | { side: 'long'; px: number };

interface FfmpegBase {
  input: string;
  output: string;
  /** Keep the frame within this ceiling (aspect kept, never upscaled). */
  ceiling?: Ceiling;
  /** Drop the audio track. */
  mute?: boolean;
}

/** Quality mode: single-pass CRF (lower = better quality, larger file). */
export interface CrfJob extends FfmpegBase {
  crf: number;
  /** H.264 unless set. AV1 has a CRF scale of its own: see `AV1_CRF`. */
  codec?: 'h264' | 'av1';
}

/** Target-size mode: two-pass at a fixed video bitrate (bits/s). */
export interface BitrateJob extends FfmpegBase {
  videoBitrate: number;
}

/**
 * Faststart-only mode: copy the streams untouched (no re-encode, no quality
 * loss) and only move the index to the front. Seconds, even for long clips.
 */
export interface RemuxJob {
  input: string;
  output: string;
  copy: true;
}

/** One ffmpeg operation. Encoding jobs output web mp4 (H.264, or AV1 when asked); a remux keeps the codecs. */
export type FfmpegJob = CrfJob | BitrateJob | RemuxJob;

/**
 * Move the `moov` index in front of the media data, so a browser can start
 * playing before the whole file has arrived. ffmpeg's default puts it at the
 * end — and then every first play waits for a second request to the file's tail.
 */
const FASTSTART = ['-movflags', '+faststart'];

/**
 * The ffmpeg scale filter for a ceiling. Sides are rounded down to even numbers, because
 * H.264 in yuv420p refuses an odd width or height; `-2` keeps the other side even too.
 */
export const scaleFilter = (ceiling: Ceiling | undefined): string | undefined => {
  if (ceiling === undefined) return undefined;
  const capped = (side: 'iw' | 'ih') => `trunc(min(${side}\\,${ceiling.px})/2)*2`;
  if (ceiling.side === 'width') return `scale=${capped('iw')}:-2`;
  return `scale=if(gte(iw\\,ih)\\,${capped('iw')}\\,-2):if(gte(iw\\,ih)\\,-2\\,${capped('ih')})`;
};

/**
 * Square pixels at the size the clip plays at. A clip can store its picture with non-square
 * pixels (a PAL 16:9 capture: 720×576 at 64:45, played as 1024×576); kept as stored, its
 * poster, its `width`/`height` and its ceiling all follow the stored size and come out in the
 * wrong proportions. An unknown ratio counts as 1, and both sides end up even for yuv420p.
 */
const SQUARE_PIXELS = 'scale=trunc(iw*sar/2)*2:trunc(ih/2)*2,setsar=1';

/** The `-vf` chain of every encode: square pixels first, then the ceiling, if any. */
export const videoFilter = (ceiling: Ceiling | undefined): string =>
  [SQUARE_PIXELS, scaleFilter(ceiling)].filter((part) => part !== undefined).join(',');

const scaleArgs = (job: FfmpegBase): string[] => ['-vf', videoFilter(job.ceiling)];

const audioArgs = (job: FfmpegBase): string[] => (job.mute ? ['-an'] : ['-c:a', 'aac']);

/**
 * The AV1 quality that looks like H.264 at CRF 28, the default of `compress`. Measured on seven
 * clips: at 45 VMAF was higher on five and 1 to 2 points lower on two, for 8 to 93% fewer bytes.
 */
export const AV1_CRF = 45;

const AV1_ENCODER = 'libsvtav1';

/** Encoder args. AV1 in 10 bits: no heavier, and smooth ground shows less banding. */
const codecArgs = ({ codec, crf }: CrfJob): string[] =>
  codec === 'av1'
    ? ['-c:v', AV1_ENCODER, '-crf', String(crf), '-preset', '6', '-pix_fmt', 'yuv420p10le']
    : ['-c:v', 'libx264', '-crf', String(crf), '-preset', 'medium', '-pix_fmt', 'yuv420p'];

/** CLI args for a single-pass (CRF) mp4 transcode. */
export const buildArgs = (job: CrfJob): string[] => [
  '-y',
  ...inputArgs(job.input),
  ...codecArgs(job),
  ...scaleArgs(job),
  ...audioArgs(job),
  ...FASTSTART,
  resolve(job.output),
];

/** CLI args for a stream-copy remux: same codecs, index moved to the front. */
const buildRemuxArgs = (job: RemuxJob): string[] => [
  '-y',
  ...inputArgs(job.input),
  '-c',
  'copy',
  ...FASTSTART,
  resolve(job.output),
];

/** Spawn ffmpeg with `args`; resolve on exit code 0, reject otherwise. */
const runFfmpeg = (args: string[]): Promise<void> =>
  new Promise((resolve, reject) => {
    const proc = spawnMedia('ffmpeg', args);
    let stderr = '';
    proc.stderr.on('data', (chunk: Buffer) => {
      stderr += chunk.toString();
    });
    proc.on('error', reject);
    proc.on('close', (code) => {
      if (code === 0) {
        resolve();
      } else {
        reject(new Error(`ffmpeg exited with code ${String(code)}\n${stderr.slice(-500)}`));
      }
    });
  });

/**
 * Two-pass encode at a target video bitrate — accurate size control.
 *
 * The pass log lives in a folder of its own from `mkdtemp`, not next to the output: x264 opens
 * its `.temp` names by a fixed pattern, so a link planted at that name in the output folder
 * would be written through.
 */
const runTwoPass = async (job: BitrateJob): Promise<void> => {
  const logDir = await mkdtemp(join(tmpdir(), 'optikit-passlog-'));
  const passlog = join(logDir, 'pass');
  const shared = [
    ...inputArgs(job.input),
    '-c:v',
    'libx264',
    '-b:v',
    String(job.videoBitrate),
    '-preset',
    'medium',
    '-pix_fmt',
    'yuv420p',
    ...scaleArgs(job),
    '-passlogfile',
    passlog,
  ];
  try {
    await runFfmpeg(['-y', ...shared, '-pass', '1', '-an', '-f', 'null', '-']);
    // Pass 1 writes nothing (`-f null`), so faststart only belongs to pass 2.
    await runFfmpeg(['-y', ...shared, '-pass', '2', ...audioArgs(job), ...FASTSTART, resolve(job.output)]);
  } finally {
    await rm(logDir, { recursive: true, force: true });
  }
};

/** Run ffmpeg or ffprobe for what it prints; rejects when it cannot start or exits with an error. */
const readOutput = (name: 'ffmpeg' | 'ffprobe', args: string[]): Promise<string> =>
  new Promise((resolve, reject) => {
    const proc = spawnMedia(name, args);
    let out = '';
    proc.stdout.on('data', (chunk: Buffer) => {
      out += chunk.toString();
    });
    proc.on('error', reject);
    proc.on('close', (code) => (code === 0 ? resolve(out) : reject(new Error(`${name} exited with code ${String(code)}`))));
  });

/** Probe a media file's duration in seconds (via ffprobe). Feeds bitrate math. */
export const probeDuration = async (input: string): Promise<number> => {
  const failure = `ffprobe could not read duration for "${input}".`;
  const out = await readOutput('ffprobe', [
    '-v', 'error', '-show_entries', 'format=duration', '-of', 'default=noprint_wrappers=1:nokey=1', ...inputArgs(input),
  ]).catch((cause: unknown) => {
    throw cause instanceof Error && cause.message.includes('not found on PATH') ? cause : new Error(failure, { cause });
  });
  const seconds = Number.parseFloat(out.trim());
  if (!Number.isFinite(seconds)) throw new Error(failure);
  return seconds;
};

/** What a page has to say about an AV1 file: its level and whether it has sound. */
const av1StreamsSchema = z.object({
  streams: z.array(z.object({ codec_type: z.string(), level: z.number().optional() })),
});

/** Read the level and the presence of sound from an AV1 file this tool wrote. */
export const probeAv1 = async (file: string): Promise<{ level: number; audio: boolean }> => {
  const out = await readOutput('ffprobe', ['-v', 'error', '-show_entries', 'stream=codec_type,level', '-of', 'json', ...inputArgs(file)]);
  const { streams } = av1StreamsSchema.parse(JSON.parse(out));
  const level = streams.find(({ codec_type }) => codec_type === 'video')?.level;
  if (level === undefined) throw new Error(`${file}: ffprobe found no video in it.`);
  return { level, audio: streams.some(({ codec_type }) => codec_type === 'audio') };
};

/**
 * Stop before any encoding when this ffmpeg was built without the AV1 encoder.
 *
 * @throws Error saying how to get it
 */
export const assertAv1Encoder = async (): Promise<void> => {
  const encoders = await readOutput('ffmpeg', ['-hide_banner', '-encoders']);
  if (encoders.includes(AV1_ENCODER)) return;
  throw new Error(`this ffmpeg has no AV1 encoder (${AV1_ENCODER}). Install a build that has it, or run without --av1.`);
};

/**
 * Strategy implementation for video (ffmpeg → mp4/H.264). Runs in an external
 * process: `spawn` + stderr, wrapped in a Promise. CRF jobs are single-pass;
 * bitrate jobs run two passes for accurate target-size control; remux jobs
 * copy the streams as-is. Every output is faststart.
 */
export class FfmpegTool implements Tool<FfmpegJob> {
  async run(job: FfmpegJob): Promise<ToolResult> {
    if ('copy' in job) {
      await runFfmpeg(buildRemuxArgs(job));
    } else if ('videoBitrate' in job) {
      await runTwoPass(job);
    } else {
      await runFfmpeg(buildArgs(job));
    }
    return { outputs: [job.output] };
  }
}

/**
 * Decode `count` evenly spaced frames from `start` over `span` seconds in ONE
 * pass, each squashed to `size`×`size` greyscale. Raw bytes, so every frame is
 * exactly `size²` long and the stream splits by arithmetic alone.
 *
 * One pass matters: a clip with a single keyframe makes every separate seek
 * decode from the start again. Squashing the aspect ratio is fine for scoring —
 * frames of one clip are only compared with each other.
 */
export const sampleGrayFrames = (
  input: string,
  { start, span, count, size }: { start: number; span: number; count: number; size: number },
): Promise<Uint8Array[]> =>
  new Promise((resolve, reject) => {
    const proc = spawnMedia('ffmpeg', [
      '-v',
      'error',
      '-ss',
      start.toFixed(3),
      '-t',
      span.toFixed(3),
      ...inputArgs(input),
      '-vf',
      `fps=${count}/${span.toFixed(3)},scale=${size}:${size},format=gray`,
      '-f',
      'rawvideo',
      '-',
    ]);
    const chunks: Buffer[] = [];
    let stderr = '';
    proc.stdout.on('data', (chunk: Buffer) => chunks.push(chunk));
    proc.stderr.on('data', (chunk: Buffer) => {
      stderr += chunk.toString();
    });
    proc.on('error', reject);
    proc.on('close', (code) => {
      if (code !== 0) {
        reject(new Error(`ffmpeg could not sample frames of "${input}".\n${stderr.slice(-300)}`));
        return;
      }
      const raw = new Uint8Array(Buffer.concat(chunks));
      const frameSize = size * size;
      const frames: Uint8Array[] = [];
      for (let offset = 0; offset + frameSize <= raw.length && frames.length < count; offset += frameSize) {
        frames.push(raw.subarray(offset, offset + frameSize));
      }
      resolve(frames);
    });
  });

/**
 * Grab one frame at `seconds` as PNG bytes (stdout, no temp file). `-ss` before
 * `-i` seeks fast and still lands on the exact frame; rotation metadata (phone
 * video) is applied, so a portrait clip gives a portrait frame; pixels are made
 * square, so the frame has the proportions the clip plays at.
 */
export const extractFrame = (input: string, seconds: number): Promise<Buffer> =>
  new Promise((resolve, reject) => {
    const proc = spawnMedia('ffmpeg', [
      '-v',
      'error',
      '-ss',
      seconds.toFixed(3),
      ...inputArgs(input),
      '-frames:v',
      '1',
      '-vf',
      SQUARE_PIXELS,
      '-f',
      'image2pipe',
      '-c:v',
      'png',
      '-',
    ]);
    const chunks: Buffer[] = [];
    let stderr = '';
    proc.stdout.on('data', (chunk: Buffer) => chunks.push(chunk));
    proc.stderr.on('data', (chunk: Buffer) => {
      stderr += chunk.toString();
    });
    proc.on('error', reject);
    proc.on('close', (code) => {
      const png = Buffer.concat(chunks);
      if (code === 0 && png.length > 0) {
        resolve(png);
      } else {
        reject(new Error(`ffmpeg could not read a frame at ${seconds.toFixed(1)}s of "${input}".\n${stderr.slice(-300)}`));
      }
    });
  });
