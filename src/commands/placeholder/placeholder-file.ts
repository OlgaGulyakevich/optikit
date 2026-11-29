import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileExists, prepareOutput } from '../../core/file.service.js';
import { logger } from '../../core/logger.js';
import { parsePlaceholderFile, type PlaceholderFile } from '../../utils/placeholder.js';

/** The file both `placeholder` and `video poster --placeholder` keep their entries in. */
export const PLACEHOLDER_FILE = 'placeholders.json';

/** Where the placeholder file lives for an output folder. */
export const placeholderPath = (outDir: string): string => join(outDir, PLACEHOLDER_FILE);

/**
 * What is already in the file, so a run for one new image keeps the rest. A link in its place is
 * refused here, before any clip or image is processed, not after.
 */
export const readPlaceholders = async (outDir: string): Promise<PlaceholderFile> => {
  const path = placeholderPath(outDir);
  await prepareOutput(path, outDir);
  return (await fileExists(path)) ? parsePlaceholderFile(await readFile(path, 'utf8'), path) : {};
};

/** Write the file and report how much it adds to a page that inlines all of it. */
export const writePlaceholders = async (outDir: string, placeholders: PlaceholderFile): Promise<void> => {
  const path = placeholderPath(outDir);
  const json = `${JSON.stringify(placeholders, null, 2)}\n`;
  await prepareOutput(path, outDir);
  await writeFile(path, json);
  const entries = Object.keys(placeholders).length;
  logger.success(`${path} (${entries} placeholder(s), ${(Buffer.byteLength(json) / 1000).toFixed(1)} kB in total)`);
};
