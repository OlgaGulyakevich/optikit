import type { Ceiling } from '../../tools/ffmpeg.tool.js';
import { VIDEO_PRESETS, type PresetName } from './video.presets.js';

/** Validated video flags fed into the resolver. */
export interface VideoFlags {
  preset?: PresetName;
  crf?: number;
  maxWidth?: number;
  mute: boolean;
}

/** Per-command fallbacks applied when a flag/preset doesn't specify a value. */
export interface VideoDefaults {
  /** CRF used when neither `--crf` nor a preset provides one. */
  crf: number;
  /** Long-side cap used when neither `--max-width` nor a preset provides one. */
  maxSide?: number;
}

/** Final settings an ffmpeg job is built from (output is always mp4). */
export interface ResolvedVideo {
  crf: number;
  ceiling?: Ceiling;
  mute: boolean;
}

/**
 * Merge preset + explicit flags + per-command defaults into the final settings.
 * Precedence: explicit flag → preset → default.
 */
export const resolveVideoConfig = (flags: VideoFlags, defaults: VideoDefaults): ResolvedVideo => {
  const longSide = flags.preset ? VIDEO_PRESETS[flags.preset].maxSide : defaults.maxSide;
  // An explicit --max-width is the person's choice of width; a preset or default is a "p" ceiling.
  const ceiling: Ceiling | undefined =
    flags.maxWidth !== undefined
      ? { side: 'width', px: flags.maxWidth }
      : longSide === undefined
        ? undefined
        : { side: 'long', px: longSide };
  return { crf: flags.crf ?? defaults.crf, ...(ceiling === undefined ? {} : { ceiling }), mute: flags.mute };
};
