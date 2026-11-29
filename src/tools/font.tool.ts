import { readFile, writeFile } from 'node:fs/promises';
import subsetFont from 'subset-font';
import type { Tool, ToolResult } from '../core/tool.js';
import { readFontInfo, type FontInfo } from '../utils/sfnt.js';

/** One font → one woff2. */
export interface FontJob {
  input: string;
  output: string;
  /** Characters to keep glyphs for; undefined keeps every glyph. */
  text?: string;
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

/**
 * Strategy implementation for fonts (HarfBuzz through subset-font, WebAssembly, in process).
 * Writes woff2 with every glyph or only those for `text`, the licence names kept.
 */
export class FontTool implements Tool<FontJob> {
  async run(job: FontJob): Promise<ToolResult> {
    const source = await readFile(job.input);
    const keepAll = job.text === undefined;
    const woff2 = await subsetFont(source, keepAll ? undefined : job.text, {
      targetFormat: 'woff2',
      preserveNameIds: LICENCE_NAME_IDS,
      keepAllGlyphs: keepAll,
    }).catch((error: unknown) => {
      throw readable(error);
    });
    await writeFile(job.output, woff2);
    return { outputs: [job.output] };
  }
}
