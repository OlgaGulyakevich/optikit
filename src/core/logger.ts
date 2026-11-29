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

export const logger = {
  /** Neutral information line (stdout). */
  info(message: string): void {
    console.log(printable(message));
  },

  /** Successful result (stdout). */
  success(message: string): void {
    console.log(`✓ ${printable(message)}`);
  },

  /** Non-fatal warning (stderr). */
  warn(message: string): void {
    console.warn(`⚠ ${printable(message)}`);
  },

  /** Failure (stderr). */
  error(message: string): void {
    console.error(`✖ ${printable(message)}`);
  },
};
