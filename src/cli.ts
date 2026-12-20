#!/usr/bin/env node
import { readFileSync } from 'node:fs';
import { Command } from 'commander';
import { ZodError } from 'zod';
import type { CliCommand } from './core/command.js';
import { exitCodeOf } from './core/defects.js';
import { contained, logger } from './core/logger.js';
import { formatIssues } from './utils/format-issues.js';
import { imgCommand } from './commands/img/img.command.js';
import { ogCommand } from './commands/og/og.command.js';
import { videoCommand } from './commands/video/video.command.js';
import { svgCommand } from './commands/svg/svg.command.js';
import { faviconCommand } from './commands/favicon/favicon.command.js';
import { trimCommand } from './commands/trim/trim.command.js';
import { iconCommand } from './commands/icon/icon.command.js';
import { placeholderCommand } from './commands/placeholder/placeholder.command.js';
import { skillCommand } from './commands/skill/skill.command.js';
import { fontCommand } from './commands/font/font.command.js';
import { siteCheckCommand } from './commands/check/check.command.js';

// Read our own version at runtime (single source of truth = package.json).
// `import.meta.url` is the ESM way to locate files relative to this module
// (there is no `__dirname` in ESM). `../package.json` works both in dev
// (src/cli.ts) and after build (dist/cli.js) — both sit one level under root.
const pkg: unknown = JSON.parse(
  readFileSync(new URL('../package.json', import.meta.url), 'utf8'),
);
const version =
  typeof pkg === 'object' && pkg !== null && 'version' in pkg && typeof pkg.version === 'string'
    ? pkg.version
    : '0.0.0';

const program = new Command();

program
  .name('optikit')
  .description(
    'Cover what frameworks leave to you (video, posters, favicons, SVG, icons) and catch defects before production.',
  )
  .version(version, '-v, --version', 'output the current version')
  // commander's own errors echo the arguments, and a shell glob turns file names into arguments.
  // Set before the commands are added, so each of them inherits it.
  .configureOutput({ writeErr: (text) => process.stderr.write(contained(text)) });

// Command registry — add a command here and it is wired up uniformly.
const commands: CliCommand[] = [
  imgCommand,
  ogCommand,
  videoCommand,
  svgCommand,
  faviconCommand,
  trimCommand,
  placeholderCommand,
  fontCommand,
  iconCommand,
  siteCheckCommand,
  skillCommand,
];
for (const command of commands) {
  command.register(program);
}

try {
  await program.parseAsync();
} catch (error) {
  // Bad flags: one line per flag instead of Zod's raw JSON dump.
  if (error instanceof ZodError) {
    formatIssues(error.issues).forEach((line) => logger.error(line));
  } else {
    logger.error(error instanceof Error ? error.message : String(error));
  }
  process.exitCode = exitCodeOf(error);
}
