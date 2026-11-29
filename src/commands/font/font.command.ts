import { readFile, stat, writeFile } from 'node:fs/promises';
import { basename, dirname, extname, join, relative, sep } from 'node:path';
import type { Command as Program } from 'commander';
import type { CliCommand } from '../../core/command.js';
import { describeInput } from '../../core/input.schema.js';
import { createTool } from '../../core/tool.factory.js';
import { assertNoFailures, runBatch } from '../../core/batch.js';
import { logger } from '../../core/logger.js';
import { collectInputs, fileExists, prepareOutput, keepSmaller } from '../../core/file.service.js';
import { fontInfoOf, type FontJob } from '../../tools/font.tool.js';
import { describeShrink } from '../../utils/file-size.js';
import { fontFaceCss, mergeFontCss, type FontFace } from '../../utils/font-face.js';
import { commonBaseDir } from '../../utils/naming.js';
import { SUBSET_NAMES, subsetText, unicodeRange } from '../../utils/unicode-subsets.js';
import { WEB_NAMES_OPTION, assertNoWebNameCollisions, outputPath } from '../../utils/web-name.js';
import { fontSchema } from './font.schema.js';

/** Font files `font` reads. */
const FONT = /\.(ttf|otf|woff2?)$/i;

/** The CSS written next to the fonts. */
const CSS_FILE = 'fonts.css';

/** `font` — TTF/OTF/WOFF → woff2, optionally cut to character subsets, with `@font-face` rules. */
export const fontCommand: CliCommand = {
  name: 'font',

  register(program: Program): void {
    program
      .command('font <input...>')
      .description('Fonts (TTF, OTF, WOFF) → woff2, optionally cut to the characters you use, with @font-face rules.')
      .option('-o, --out <dir>', 'output directory (default: optimized)')
      .option('--subset <list>', `keep only these characters: ${SUBSET_NAMES.join(', ')} (comma-separated)`)
      .option(...WEB_NAMES_OPTION)
      .action(async (input: string[], options: Record<string, unknown>) => {
        await fontCommand.run({ input, ...options });
      });
  },

  async run(raw: unknown): Promise<void> {
    const config = fontSchema.parse(raw); // runtime boundary: unknown → FontConfig

    const files = (await collectInputs(config.input, config.out)).filter((file) => FONT.test(file));
    if (files.length === 0) {
      logger.warn(`No TTF/OTF/WOFF/WOFF2 files found for "${describeInput(config.input)}".`);
      return;
    }

    const base = commonBaseDir(files);
    if (config.webNames) assertNoWebNameCollisions(files, base);
    const tool = createTool('harfbuzz');
    const text = config.subset ? subsetText(config.subset) : undefined;
    const range = config.subset ? unicodeRange(config.subset) : undefined;
    const faces: FontFace[] = [];

    // Read and check the fonts.css of earlier runs now, before any font is converted: a file
    // optikit did not write stops the run here, not after the work.
    const cssOutput = join(config.out, CSS_FILE);
    await prepareOutput(cssOutput, config.out);
    const existingCss = (await fileExists(cssOutput)) ? await readFile(cssOutput, 'utf8') : undefined;
    mergeFontCss(existingCss, [], cssOutput);

    const failed = await runBatch(files, (input) => input, async (input) => {
      const stem = basename(input, extname(input));
      const output = outputPath(config.out, join(config.out, relative(base, dirname(input)), `${stem}.woff2`), config.webNames);
      await prepareOutput(output, config.out, input);

      const info = await fontInfoOf(await readFile(input));
      const job: FontJob = { input, output, ...(text === undefined ? {} : { text }) };
      await tool.run(job);

      // woff2 → woff2 with every glyph is a re-encode of the same thing: never hand back a bigger file.
      const keptOriginal = text === undefined && extname(input).toLowerCase() === '.woff2' && (await keepSmaller(input, output));
      const [before, after] = await Promise.all([stat(input), stat(output)]);
      logger.success(
        keptOriginal ? `${output} (kept original, it is smaller)` : `${output} (${describeShrink(before.size, after.size)})`,
      );
      if (info.embedding === 'restricted') {
        logger.warn(`${input}: the font marks itself as not embeddable (OS/2 fsType). Check that its licence allows web use before it ships.`);
      }

      faces.push({
        family: info.family,
        weight: info.weight,
        italic: info.italic,
        url: relative(config.out, output).split(sep).join('/'),
        ...(range === undefined ? {} : { unicodeRange: range }),
      });
    });

    if (faces.length > 0) {
      const css = fontFaceCss(faces);
      await writeFile(cssOutput, mergeFontCss(existingCss, faces, cssOutput));
      logger.success(existingCss === undefined ? cssOutput : `${cssOutput} (rules of earlier runs kept)`);
      logger.text(`\n${css}`);
    }
    assertNoFailures(failed, files.length);

    logger.info(`Done: ${files.length} font(s) written to "${config.out}" as woff2.`);
  },
};
