import { readFile, writeFile } from 'node:fs/promises';
import subsetFont from 'subset-font';
import type { Tool, ToolResult } from '../core/tool.js';
import type { AxisPins, FontAxis } from '../utils/font-axes.js';
import { readFontInfo, type FontInfo } from '../utils/sfnt.js';

/** One font → one woff2. */
export interface FontJob {
  input: string;
  output: string;
  /** Characters to keep glyphs for; undefined keeps every glyph. */
  text?: string;
  /** Axes of a variable font to fix at one value; the others stay variable. */
  pins?: AxisPins;
}

/**
 * `name` ids kept through subsetting: 0 copyright, 13 licence description, 14 licence URL.
 * HarfBuzz drops them by default, and a font should not lose its own licence on the way to a site.
 */
const LICENCE_NAME_IDS = [0, 13, 14];

/** subset-font's own message for bytes that are not a font, as people should read it. */
const readable = (error: unknown): Error =>
  error instanceof Error && error.message.startsWith('Unrecognized font signature')
    ? new Error('not a font file: expected TTF, OTF, WOFF or WOFF2', { cause: error })
    : error instanceof Error
      ? error
      : new Error(String(error));

/**
 * What a font in any supported format (TTF, OTF, WOFF, WOFF2) says about itself. WOFF and WOFF2
 * are unpacked to SFNT by a pass that keeps every glyph and the family names (1, 16).
 */
export const fontInfoOf = async (font: Buffer): Promise<FontInfo> => {
  try {
    return readFontInfo(
      await subsetFont(font, undefined, { targetFormat: 'sfnt', keepAllGlyphs: true, preserveNameIds: [1, 2, 16, 17] }),
    );
  } catch (error) {
    throw readable(error);
  }
};

/** One pass of HarfBuzz: woff2 with the glyphs and axes the job asks for, the licence names kept. */
const toWoff2 = async (source: Buffer, { text, pins }: Pick<FontJob, 'text' | 'pins'>): Promise<Buffer> => {
  try {
    return await subsetFont(source, text, {
      targetFormat: 'woff2',
      preserveNameIds: LICENCE_NAME_IDS,
      keepAllGlyphs: text === undefined,
      ...(pins === undefined ? {} : { variationAxes: pins }),
    });
  } catch (error) {
    throw readable(error);
  }
};

/**
 * Strategy implementation for fonts (HarfBuzz through subset-font, WebAssembly, in process).
 * Writes woff2 with every glyph or only those for `text`, the licence names kept.
 */
export class FontTool implements Tool<FontJob> {
  async run(job: FontJob): Promise<ToolResult> {
    await writeFile(job.output, await toWoff2(await readFile(job.input), job));
    // With an axis fixed, the original is another font: never hand it back for being lighter.
    return { outputs: [job.output], preserveOutput: job.pins !== undefined };
  }
}

/**
 * How many bytes the written file would lose with each axis alone fixed at its default. Costs one
 * more pass per axis, so the caller asks only when the answer can matter.
 */
export const axisSavings = async (job: FontJob, axes: readonly FontAxis[], size: number): Promise<Record<string, number>> => {
  const source = await readFile(job.input);
  const savings: Record<string, number> = {};
  for (const axis of axes) {
    const lighter = await toWoff2(source, { ...job, pins: { ...job.pins, [axis.tag]: axis.default } });
    savings[axis.tag] = size - lighter.length;
  }
  return savings;
};
