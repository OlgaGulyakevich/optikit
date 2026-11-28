/**
 * Named video presets. A preset is a bundle of settings (currently a resolution
 * ceiling); explicit flags can still override individual values. `mobile` /
 * `desktop` cap the longer side of the frame, so vertical clips are capped too; never upscaling.
 */
export const VIDEO_PRESETS = {
  mobile: { maxSide: 1280 }, // 720p: 1280×720 wide, 720×1280 tall
  desktop: { maxSide: 1920 }, // 1080p: 1920×1080 wide, 1080×1920 tall
} as const;

/** Valid `--preset` values, derived from the presets object. */
export type PresetName = keyof typeof VIDEO_PRESETS;
