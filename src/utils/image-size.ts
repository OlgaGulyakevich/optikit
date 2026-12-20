/**
 * Sizes of the images `img` writes: pure arithmetic, no IO.
 */

/** Width and height in pixels, as a person sees the image (after the EXIF turn). */
export interface Size {
  width: number;
  height: number;
}

/**
 * The size of one output: the long side within `maxSide`, then multiplied by `scale`. Never larger
 * than the source. Both sides are counted here rather than left to the encoder, because rounding
 * the width first can push the height of a portrait photo a pixel over the cap.
 */
export const targetSize = (
  source: Size,
  { maxSide = Infinity, scale = 1 }: { maxSide?: number; scale?: number },
): Size => {
  const factor = Math.min(1, maxSide / Math.max(source.width, source.height)) * scale;
  const side = (px: number) => Math.max(1, Math.round(px * factor));
  return { width: side(source.width), height: side(source.height) };
};

/**
 * The widths to write for one source, ascending. A step wider than the source cannot be made without
 * enlarging, so the source width stands in for all of them: the sharpest copy is never lost.
 */
export const widthLadder = (widths: readonly number[], sourceWidth: number): number[] =>
  [...new Set(widths.map((width) => Math.min(width, sourceWidth)))].sort((a, b) => a - b);

/** A relative path as a URL: each part percent-encoded, the slashes kept. */
export const encodePath = (path: string): string => path.split('/').map(encodeURIComponent).join('/');

/** The value of a `srcset` attribute, where a space would end the address. */
export const srcsetOf = (files: readonly { path: string; width: number }[]): string =>
  files.map(({ path, width }) => `${encodePath(path)} ${width}w`).join(', ');
