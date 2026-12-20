import { onTestFinished, vi } from 'vitest';

/**
 * Take what the code under test prints, line by line: `out` for stdout, `err` for stderr. Keeps the
 * test report quiet and lets a test read the lines a person would see. The console comes back when
 * the test ends, also when it fails. Call it once per test, or in `beforeEach`.
 *
 * The one double in the tests. Engines, files and processes are real.
 */
export const captureOutput = (): { out: string[]; err: string[] } => {
  const out: string[] = [];
  const err: string[] = [];
  const into = (method: 'log' | 'warn' | 'error', lines: string[]) =>
    // oxlint-disable-next-line landmines/no-test-doubles -- the console is the edge of the tool: only the printing is replaced, the code that writes the lines runs
    vi.spyOn(console, method).mockImplementation((line: string) => void lines.push(line));
  into('log', out);
  into('warn', err);
  into('error', err);
  onTestFinished(() => {
    vi.restoreAllMocks();
  });
  return { out, err };
};
