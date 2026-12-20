import { basename, dirname, extname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import type { SharpFormat, SharpJob } from '../tools/sharp.tool.js';
import { avifQualityFor } from './avif-quality.js';
import { targetSize, widthLadder, type Size } from './image-size.js';

/** Where and how image jobs are produced. */
export interface ImageNamingOptions {
  /** Base directory the inputs are relative to (used to mirror structure). */
  inputBase: string;
  /** Output directory root; the input's sub-structure is mirrored under it. */
  outDir: string;
  /** Encoding quality (1–100) for the generated variants. */
  quality: number;
  /** Also emit AVIF variants alongside WebP. */
  avif?: boolean;
  /** Encode AVIF at the quicker effort. */
  fast?: boolean;
  /** Treat plain (suffix-less) inputs as @2x and emit the full retina pack. */
  retina?: boolean;
  /** Longest side of the largest output, in pixels. Never enlarges. */
  maxSide?: number;
}

const RASTER = /\.(png|jpe?g)$/i;
const WEBP = /\.webp$/i;

/**
 * AVIF effort, 0–9. Measured on sample photos against sharp's default 4: 6 is 2–3%
 * lighter for ~3x the time; 7 adds under 0.5% for ~4x, 9 about the same for ~8x.
 */
const AVIF_EFFORT = 6;
const AVIF_EFFORT_FAST = 4;

/** Forward slashes on every OS: glob patterns need them, and `commonBaseDir` splits on them. */
export const toPosixPath = (path: string, separator: string = sep): string =>
  separator === '/' ? path : path.split(separator).join('/');

/** Sharp format that preserves the source raster format (png stays png, jpg → jpeg). */
const originalFormat = (ext: string): SharpFormat =>
  ext.toLowerCase() === '.png' ? 'png' : 'jpeg';

/** Output path mirroring the input's location relative to `inputBase` under `outDir`. */
const outPath = (input: string, fileName: string, opts: Pick<ImageNamingOptions, 'inputBase' | 'outDir'>): string =>
  join(opts.outDir, relative(opts.inputBase, dirname(input)), fileName);

/** Build one job; `scale` is omitted for full-size outputs. */
const makeJob = (
  input: string,
  fileName: string,
  format: SharpFormat,
  opts: ImageNamingOptions,
  scale?: number,
): SharpJob => {
  const encoding =
    format === 'avif'
      ? { quality: avifQualityFor(opts.quality), effort: opts.fast ? AVIF_EFFORT_FAST : AVIF_EFFORT }
      : { quality: opts.quality };
  const cap = opts.maxSide === undefined ? {} : { maxSide: opts.maxSide };
  const base = { input, output: outPath(input, fileName, opts), format, ...encoding, ...cap };
  return scale === undefined ? base : { ...base, scale };
};

/**
 * Full retina pack for a `@2x` source with bare name `core`: the original format
 * at @1x (half) and @2x (full), WebP at both densities, and AVIF at both when
 * `opts.avif`. Only downscales — never upscales. For a WebP source the original format is WebP.
 */
const retinaPack = (
  input: string,
  core: string,
  ext: string,
  opts: ImageNamingOptions,
): SharpJob[] => {
  const orig = originalFormat(ext);
  const originals = WEBP.test(ext)
    ? []
    : [makeJob(input, `${core}@1x${ext}`, orig, opts, 0.5), makeJob(input, `${core}@2x${ext}`, orig, opts)];
  const jobs: SharpJob[] = [
    ...originals,
    makeJob(input, `${core}@1x.webp`, 'webp', opts, 0.5),
    makeJob(input, `${core}@2x.webp`, 'webp', opts),
  ];
  if (opts.avif) {
    jobs.push(
      makeJob(input, `${core}@1x.avif`, 'avif', opts, 0.5),
      makeJob(input, `${core}@2x.avif`, 'avif', opts),
    );
  }
  return jobs;
};

/** Modern-format output for one image: WebP, plus AVIF when `opts.avif`. */
const webpPack = (input: string, name: string, opts: ImageNamingOptions): SharpJob[] => {
  const jobs = [makeJob(input, `${name}.webp`, 'webp', opts)];
  if (opts.avif) jobs.push(makeJob(input, `${name}.avif`, 'avif', opts));
  return jobs;
};

/**
 * Plan the sharp jobs for a batch of raster inputs, applying the `@1x`/`@2x`
 * retina rules. Pure: pairing is derived from `inputs` itself, no filesystem
 * access — the caller globs the files and passes the list.
 *
 * - `*@2x` → 4-variant pack (original @1x/@2x + WebP @1x/@2x); +AVIF with `avif`
 * - `*@1x` with a `@2x` sibling → skipped (the sibling already emits it)
 * - `*@1x` without a sibling → WebP (+AVIF) at its size
 * - plain file → WebP (+AVIF); with `retina`, treated as `@2x` (full pack)
 * - a WebP → the same, when the caller passes one (see `preferOriginals`)
 * - other inputs are ignored
 */
export const buildImageJobs = (
  inputs: readonly string[],
  opts: ImageNamingOptions,
): SharpJob[] => {
  const present = new Set(inputs);
  const jobs: SharpJob[] = [];

  for (const input of inputs) {
    if (!RASTER.test(input) && !WEBP.test(input)) continue;

    const ext = extname(input);
    const stem = basename(input, ext);

    if (stem.endsWith('@2x')) {
      jobs.push(...retinaPack(input, stem.slice(0, -'@2x'.length), ext, opts));
      continue;
    }

    if (stem.endsWith('@1x')) {
      const counterpart = join(dirname(input), `${stem.slice(0, -'@1x'.length)}@2x${ext}`);
      if (present.has(counterpart)) continue; // @2x sibling already covers this
      jobs.push(...webpPack(input, stem, opts));
      continue;
    }

    jobs.push(...(opts.retina ? retinaPack(input, stem, ext, opts) : webpPack(input, stem, opts)));
  }

  return jobs;
};

/**
 * Which photos to write at several widths. A width leaves no room for the density in the name, so
 * of `hero.png` and `hero@2x.png`, one picture at two sizes, only the `@2x` is taken.
 *
 * @param nameOf - where a photo's files will go, without the width; web names are applied by then
 * @throws Error when two photos would still get one name (`lake.png` and `lake.jpg`)
 */
export const pickForWidths = (
  inputs: readonly string[],
  nameOf: (input: string) => string,
): { sources: string[]; skipped: { file: string; larger: string }[] } => {
  const present = new Set(inputs);
  const skipped: { file: string; larger: string }[] = [];
  const taken = new Map<string, string>();
  for (const input of inputs) {
    const ext = extname(input);
    const larger = `${input.slice(0, -ext.length).replace(/@1x$/, '')}@2x${ext}`;
    if (present.has(larger)) {
      skipped.push({ file: input, larger });
      continue;
    }
    const name = nameOf(input);
    const other = taken.get(name);
    if (other !== undefined) {
      throw new Error(`--widths would give ${other} and ${input} the same names. Rename one, or run them into different folders.`);
    }
    taken.set(name, input);
  }
  return { sources: [...taken.values()], skipped };
};

/** Name of a photo's files at several widths, before the width: the density leaves it. */
export const widthStem = (input: string): string => basename(input, extname(input)).replace(/@[12]x$/, '');

/**
 * Drop each WebP that has a PNG or JPG of the same name in its folder, whatever the density: the WebP
 * was made from it, so the copies should be too.
 */
export const preferOriginals = (
  inputs: readonly string[],
): { files: string[]; skipped: { file: string; original: string }[] } => {
  const key = (input: string) => join(dirname(input), widthStem(input));
  const originals = new Map(inputs.filter((input) => RASTER.test(input)).map((input) => [key(input), input]));
  const skipped = inputs.flatMap((file) => {
    const original = WEBP.test(file) ? originals.get(key(file)) : undefined;
    return original === undefined ? [] : [{ file, original }];
  });
  const dropped = new Set(skipped.map(({ file }) => file));
  return { files: inputs.filter((input) => !dropped.has(input)), skipped };
};

/**
 * Plan one photo at several widths: `photo-800.webp`, `photo-1600.webp`, and AVIF beside each when
 * `opts.avif`. Never enlarges (see `widthLadder`). A density suffix leaves the name, because the
 * width now says what the file is.
 *
 * @param source - the photo's own size, read by the caller
 */
export const buildWidthJobs = (
  input: string,
  source: Size,
  widths: readonly number[],
  opts: ImageNamingOptions,
): (SharpJob & { resize: Size })[] => {
  const core = widthStem(input);
  const formats: SharpFormat[] = opts.avif ? ['webp', 'avif'] : ['webp'];

  return widthLadder(widths, source.width).flatMap((width) =>
    formats.map((format) => ({
      ...makeJob(input, `${core}-${width}.${format}`, format, opts),
      resize: { width, height: targetSize(source, { scale: width / source.width }).height },
    })),
  );
};

/** Options for og jobs — a subset of the image options (no retina/avif), and the size to cover. */
export type OgNamingOptions = Pick<ImageNamingOptions, 'inputBase' | 'outDir' | 'quality'> & { size: Size };

/**
 * Plan og-image jobs, each a `cover` crop to `opts.size`, mirroring the input structure under the
 * out dir. A photo becomes `<name>-og.jpg`. A drawn cover (SVG) becomes `<name>-og.png`: JPEG
 * smears the edges of type and flat colour. It is put on white, because networks show a
 * transparent preview on a ground of their own, often black.
 */
export const buildOgJobs = (inputs: readonly string[], opts: OgNamingOptions): SharpJob[] =>
  inputs.flatMap((input): SharpJob[] => {
    const stem = basename(input, extname(input));
    const resize = { ...opts.size, fit: 'cover' } as const;
    if (RASTER.test(input)) {
      return [{ input, output: outPath(input, `${stem}-og.jpg`, opts), format: 'jpeg', quality: opts.quality, resize }];
    }
    if (extname(input).toLowerCase() !== '.svg') return [];
    return [{ input, output: outPath(input, `${stem}-og.png`, opts), format: 'png', background: '#ffffff', resize }];
  });

/**
 * Longest common parent directory of `files` — the base for mirroring the input
 * structure under the out dir. Returns '.' when relative files share no parent,
 * and '/' when absolute files share only the root.
 *
 * Mixed relative and absolute files are compared resolved: compared as given, they
 * share nothing, '.' comes back, and an absolute file's output path climbs out of
 * the out dir through '..'. So are relative files that go up through '..'
 * (`../shared/logo.png` beside `hero.png`), for the same reason.
 */
export const commonBaseDir = (files: readonly string[]): string => {
  const mixed = files.some((file) => isAbsolute(file)) && !files.every((file) => isAbsolute(file));
  const climbs = files.some((file) => toPosixPath(file).split('/').includes('..'));
  const paths = mixed || climbs ? files.map((file) => toPosixPath(resolve(file))) : files;
  const dirs = paths.map((file) => dirname(file).split('/'));
  const [first, ...rest] = dirs;
  if (!first) return '.';

  let common = first;
  for (const segs of rest) {
    let i = 0;
    while (i < common.length && i < segs.length && common[i] === segs[i]) i++;
    common = common.slice(0, i);
  }

  // ['', …] is an absolute path; ['' ] alone is the root itself.
  if (common.length === 1 && common[0] === '') return '/';
  const base = common.join('/');
  return base === '' ? '.' : base;
};
