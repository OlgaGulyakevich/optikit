// optikit plugin hook (PostToolUse on Write and Edit). Read only, no network.
//
// When the agent writes an SVG, an HTML page or a clip, run `optikit check` on that one file. A defect
// is printed on stderr with exit 2, which Claude Code shows to the agent, so it can fix the file
// before moving on. When optikit is not installed, or the file is of another kind, it does nothing.
import { spawnSync } from 'node:child_process';
import process from 'node:process';

const CHECKED = /\.(svg|html?|mp4|m4v|mov)$/i;

let input = '';
for await (const chunk of process.stdin) input += chunk;

let event;
try {
  event = JSON.parse(input);
} catch {
  process.exit(0);
}
const file = event?.tool_input?.file_path;
if (typeof file !== 'string' || !CHECKED.test(file)) process.exit(0);

// On Windows the binary is a .cmd, which Node runs only through a shell, and a shell would read the
// file path as part of a command line. The path comes from the agent's edit: skip rather than risk it.
if (process.platform === 'win32') process.exit(0);

// Only the optikit the person installed for the machine (on the PATH). A hook runs without asking,
// so it must not run a binary from the project: in a cloned repository, node_modules/.bin could hold
// anything. Not npx either: outside a project that depends on optikit it looks up the registry,
// where the bare name `optikit` is someone else's package.
const bin = 'optikit';

// `dims` is left out: a box sized by CSS does not jump, and an edit-time hook cannot see the CSS.
const run = spawnSync(bin, ['check', file, '--skip', 'dims', '--json'], { encoding: 'utf8', timeout: 20_000 });
if (run.error || run.stdout.trim() === '') process.exit(0);

let report;
try {
  report = JSON.parse(run.stdout);
} catch {
  process.exit(0);
}
const defects = Array.isArray(report?.defects) ? report.defects : [];
if (defects.length === 0) process.exit(0);

process.stderr.write(
  `optikit check found ${defects.length} defect(s) in ${file}:\n` +
    defects.map((d) => `- ${d.kind}: ${d.message}`).join('\n') +
    '\nFix them before moving on. The optikit skills say how.\n',
);
process.exit(2);
