/**
 * How a gate (`check`, `svg check`, `video check`) ends when it does not pass. Two different
 * events, told apart by the exit code: a defect is for whoever made the file, a file that could
 * not be read is for whoever set the check up.
 *
 * - `DefectsFound` → exit 2: every file was read, some have defects
 * - any other error → exit 1: nothing to check, or a file that could not be read
 */
export class DefectsFound extends Error {
  override name = 'DefectsFound';
}

/** Exit code for an error that reached the top of the CLI. */
export const exitCodeOf = (error: unknown): 1 | 2 => (error instanceof DefectsFound ? 2 : 1);

/**
 * End a gate that did not pass. One unread file makes the whole run "could not check", whatever
 * the others showed: a partial look is not a verdict. The commands to run next come last, each on
 * a line of its own, so nothing gets stuck to a command.
 */
export const failGate = ({ summary, next, unread }: { summary?: string; next: readonly string[]; unread: number }): never => {
  const partial = unread > 0 ? `${unread} file(s) could not be read, so the check is not complete.` : undefined;
  const first = [summary, partial].filter((part) => part !== undefined).join(' ');
  const message = [first, ...next.map((step) => `Next, ${step}`)].join('\n');
  throw unread > 0 ? new Error(message) : new DefectsFound(message);
};
