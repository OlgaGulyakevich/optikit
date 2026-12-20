import { encodePath } from './image-size.js';

/** Where the AV1 file goes: next to the H.264 one, `hero.mp4` → `hero.av1.mp4`. */
export const av1Name = (h264: string): string => h264.replace(/\.mp4$/, '.av1.mp4');

/**
 * The `codecs` value for a file this tool wrote: Main profile, 10 bits, AAC when there is sound.
 * The browser reads it before it downloads anything, and skips the file when it cannot play it.
 *
 * @param level - `seq_level_idx` as ffprobe reports it: 8 is level 4.0, 1080p at 30 frames
 */
export const av1Codecs = ({ level, audio }: { level: number; audio: boolean }): string =>
  `av01.0.${String(level).padStart(2, '0')}M.10${audio ? ', mp4a.40.2' : ''}`;

/** The two `<source>` elements, AV1 first: a browser takes the first one it can play. */
export const sourcePair = (h264: string, codecs: string): string =>
  [
    `<source src="${encodePath(av1Name(h264))}" type='video/mp4; codecs="${codecs}"'>`,
    `<source src="${encodePath(h264)}" type="video/mp4">`,
  ].join('\n');
