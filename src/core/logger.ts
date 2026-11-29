/**
 * Central console output for the CLI (Singleton as a module-level object).
 *
 * Routing every message through one place keeps formatting consistent and lets
 * us change output behaviour later (quiet mode, `--json`, colors) without
 * touching scattered `console.*` calls. Errors and warnings go to stderr so
 * that piping stdout (e.g. `optikit ... > files.txt`) stays clean.
 */

/**
 * Control characters but newline and tab. Messages carry file names and text read from files,
 * which whoever sent the files chose; an ESC sequence in one would drive the terminal.
 */
// eslint-disable-next-line no-control-regex -- matching control characters is the point
const CONTROL = /[\u0000-\u0008\u000b-\u001f\u007f-\u009f]/g;
const printable = (message: string): string => message.replace(CONTROL, '');

/**
 * Every line after the first, indented. A file name can hold a line feed, and the text after it
 * would otherwise start a line of its own that reads like optikit's (`✓ all icons centred`) or
 * like a CI log command (`::error::`), which only counts at the start of a line.
 */
export const contained = (message: string): string =>
  printable(message)
    .split('\n')
    .map((line, i) => (i === 0 || line === '' ? line : `  ${line}`))
    .join('\n');

export const logger = {
  /**
   * optikit's own multi-line text, a snippet to paste (stdout), printed as written. Only for text
   * optikit composes: a file name in it could start a line of its own.
   */
  text(message: string): void {
    console.log(printable(message));
  },

  /** Neutral information line (stdout). */
  info(message: string): void {
    console.log(contained(message));
  },

  /** Successful result (stdout). */
  success(message: string): void {
    console.log(`✓ ${contained(message)}`);
  },

  /** Non-fatal warning (stderr). */
  warn(message: string): void {
    console.warn(`⚠ ${contained(message)}`);
  },

  /** Failure (stderr). */
  error(message: string): void {
    console.error(`✖ ${contained(message)}`);
  },
};
