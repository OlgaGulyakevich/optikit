import { copyFile, readFile } from 'node:fs/promises';
import sharp from 'sharp';
import type { Tool, ToolResult } from '../core/tool.js';
import type { Ceiling } from './ffmpeg.tool.js';
import { targetSize, type Size } from '../utils/image-size.js';
import { aspectRatioOf, placeholderWidthFor, type Placeholder } from '../utils/placeholder.js';

/** Output formats the sharp engine can produce in optikit. */
export type SharpFormat = 'webp' | 'avif' | 'png' | 'jpeg';

/** How an absolute resize fits the target box (sharp `fit`). */
export type ResizeFit = 'cover' | 'contain' | 'fill' | 'inside' | 'outside';

/**
 * One sharp operation: read `input`, optionally resize, encode to `format` at
 * `quality`, write to `output`. `resize` gives the size outright; `maxSide` and `scale`
 * work from the source's own size and combine (the cap first).
 */
export interface SharpJob {
  input: string;
  output: string;
  format: SharpFormat;
  /** Encoding quality (1–100). Omit to keep the format with default (near-lossless) encoding. */
  quality?: number;
  /** CPU effort for the encoder (AVIF: 0–9). Omit for sharp's default. */
  effort?: number;
  /** Downscale factor, e.g. 0.5 for @2x → @1x. Omit (or 1) to keep original size. */
  scale?: number;
  /** Longest side allowed, in pixels. A smaller source is not enlarged. */
  maxSide?: number;
  /** Absolute target box, e.g. og 1200×630 with `fit: 'cover'`. */
  resize?: { width: number; height: number; fit?: ResizeFit };
  /** Trim transparent padding at this threshold (higher = more aggressive). */
  trim?: number;
  /** Fill all transparency with this colour; the output has no alpha left. */
  background?: string;
}

/**
 * Open a source from its bytes, never from its path. Given a path, librsvg resolves an SVG's
 * `<image href>` and `xi:include` against the file's folder, so a logo from someone else could
 * draw the `.env` or a private photo next to it into icons that get published. The content
 * decides the format, not the name, so every source is read this way, not only `.svg`.
 */
const open = async (input: string) => sharp(await readFile(input), { autoOrient: true });

/**
 * Strategy implementation for raster images (sharp). In-process: each job is a
 * single `sharp(...).toFile(...)`. Absolute dimensions for a `scale` are read
 * from the source here (IO), so the naming layer can stay pure.
 */
export class SharpTool implements Tool<SharpJob> {
  async run(job: SharpJob): Promise<ToolResult> {
    // Encoders drop the EXIF tag, so without this a phone photo comes out on its side.
    const pipeline = await open(job.input);

    if (job.trim !== undefined) {
      pipeline.trim({ background: { r: 0, g: 0, b: 0, alpha: 0 }, threshold: job.trim });
    }

    const metadata = await pipeline.metadata();
    const source = metadata.autoOrient;
    const size = job.resize ?? targetSize(source, job);
    const sameSize = size.width === source.width && size.height === source.height;

    // WebP to WebP at the same size: a second lossy pass only costs quality, so the file is copied.
    // Not when it carries metadata: a copy would publish the place a photo was taken.
    const webpAgain = metadata.format === 'webp' && job.format === 'webp';
    const bare = metadata.exif === undefined && metadata.xmp === undefined && metadata.iptc === undefined;
    if (webpAgain && sameSize && bare && job.trim === undefined && job.background === undefined) {
      await copyFile(job.input, job.output);
      return { outputs: [job.output], preserveOutput: true };
    }

    const resized = job.resize !== undefined || !sameSize;
    if (job.resize) {
      pipeline.resize(job.resize.width, job.resize.height, { fit: job.resize.fit });
    } else if (resized) {
      pipeline.resize({ ...size, fit: 'fill' });
    }

    if (job.background !== undefined) {
      pipeline.flatten({ background: job.background });
    }

    await pipeline
      .toFormat(job.format, {
        ...(job.quality === undefined ? {} : { quality: job.quality }),
        ...(job.effort === undefined ? {} : { effort: job.effort }),
      })
      .toFile(job.output);

    // An image made smaller on purpose must not be swapped for the original, however light that is.
    // Nor a WebP written again: what was left out is its metadata.
    return { outputs: [job.output], preserveOutput: resized || webpAgain };
  }
}

/** Whether an image moves. The other functions here read only the first frame. */
export const isAnimated = async (input: string): Promise<boolean> =>
  ((await (await open(input)).metadata()).pages ?? 1) > 1;

/** Width and height of an image as a person sees it, after the EXIF turn. */
export const imageSize = async (input: string): Promise<Size> => {
  const { autoOrient } = await (await open(input)).metadata();
  return { width: autoOrient.width, height: autoOrient.height };
};

/**
 * Rasterize SVG text and return only its alpha plane (one byte per pixel).
 * Feeds the optical-centre maths, which cares about where the ink is, not its
 * colour — librsvg draws `currentColor` as black, which is all we need.
 * The SVG must already carry the pixel `width`/`height` it should render at.
 */
export const renderAlpha = async (
  svg: string,
): Promise<{ alpha: Uint8Array; width: number; height: number }> => {
  const { data, info } = await sharp(Buffer.from(svg))
    .ensureAlpha()
    .extractChannel('alpha')
    .raw()
    .toBuffer({ resolveWithObject: true });
  return { alpha: new Uint8Array(data), width: info.width, height: info.height };
};

/** Render an image to a `side`×`side` square of raw RGBA, cropped the way the favicon sizes are. */
export const renderRgba = async (input: string, side: number): Promise<Uint8Array> => {
  const data = await (await open(input)).resize(side, side, { fit: 'cover' }).ensureAlpha().raw().toBuffer();
  return new Uint8Array(data);
};

/**
 * The size ffmpeg gives a frame under a ceiling: the capped side rounded down to an even number,
 * the other side scaled and rounded to the nearest even one (its `-2`). A poster sized this way
 * matches the clip `compress` writes, pixel for pixel.
 */
export const scaledSize = (
  { width, height }: { width: number; height: number },
  ceiling: Ceiling,
): { width: number; height: number } => {
  const evenDown = (n: number) => Math.trunc(n / 2) * 2;
  const evenNearest = (n: number) => Math.round(n / 2) * 2;
  if (ceiling.side === 'width' || width >= height) {
    const w = evenDown(Math.min(width, ceiling.px));
    return { width: w, height: evenNearest((height * w) / width) };
  }
  const h = evenDown(Math.min(height, ceiling.px));
  return { width: evenNearest((width * h) / height), height: h };
};

/**
 * Encode an in-memory image to WebP at `output`, within `ceiling` (never upscaled). Returns the
 * size written, for the `width` and `height` of the `<video>` it serves.
 */
export const saveWebp = async (
  image: Buffer,
  output: string,
  { ceiling, quality }: { ceiling: Ceiling; quality: number },
): Promise<{ width: number; height: number }> => {
  const { autoOrient: frame } = await sharp(image).metadata();
  const size = scaledSize(frame, ceiling);
  const { width, height } = await sharp(image, { autoOrient: true })
    .resize({ ...size, fit: 'fill' })
    .webp({ quality })
    .toFile(output);
  return { width, height };
};

/**
 * Encode a frame as an inline WebP placeholder plus its aspect ratio. Without a chosen
 * `width` it is an eighth of the poster, counted after the same ceiling.
 */
export const encodePlaceholder = async (
  image: Buffer,
  { ceiling, quality, width }: { ceiling: Ceiling; quality: number; width?: number },
): Promise<Placeholder> => {
  const { autoOrient: frame } = await sharp(image).metadata();
  const small = await sharp(image, { autoOrient: true })
    .resize({ width: width ?? placeholderWidthFor(scaledSize(frame, ceiling).width), withoutEnlargement: true })
    .webp({ quality, effort: 6 })
    .toBuffer();
  return {
    placeholder: `data:image/webp;base64,${small.toString('base64')}`,
    aspectRatio: aspectRatioOf(frame.width, frame.height),
  };
};

/** Escape text for an SVG `<text>` node. */
const escapeXml = (text: string) =>
  text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/**
 * Lay frames out in a grid, each with its label on a dark band — a contact
 * sheet to choose a poster from at a glance. Labels are drawn as SVG text,
 * which sharp (librsvg) renders with the system sans-serif font.
 */
export const saveContactSheet = async (
  tiles: readonly { image: Buffer; label: string }[],
  output: string,
  { columns, tileWidth }: { columns: number; tileWidth: number },
): Promise<void> => {
  const resized = await Promise.all(
    tiles.map(async ({ image, label }) => {
      const { data, info } = await sharp(image).resize({ width: tileWidth }).toBuffer({ resolveWithObject: true });
      return { data, height: info.height, label };
    }),
  );
  const tileHeight = Math.max(...resized.map((tile) => tile.height));
  const gap = 8;
  const rows = Math.ceil(resized.length / columns);
  const band = 36;

  const layers = resized.flatMap((tile, i) => {
    const left = gap + (i % columns) * (tileWidth + gap);
    const top = gap + Math.floor(i / columns) * (tileHeight + gap);
    const caption = Buffer.from(
      `<svg width="${tileWidth}" height="${band}"><rect width="100%" height="100%" fill="#000" fill-opacity="0.65"/>` +
        `<text x="12" y="25" font-family="sans-serif" font-size="18" fill="#fff">${escapeXml(tile.label)}</text></svg>`,
    );
    return [
      { input: tile.data, left, top },
      { input: caption, left, top: top + tile.height - band },
    ];
  });

  await sharp({
    create: {
      width: gap + columns * (tileWidth + gap),
      height: gap + rows * (tileHeight + gap),
      channels: 3,
      background: '#1a1a1a',
    },
  })
    .composite(layers)
    .jpeg({ quality: 85 })
    .toFile(output);
};
