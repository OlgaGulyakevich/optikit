/** What a gate reports, and what each kind needs next. */
export type DefectKind = 'faststart' | 'svg' | 'name' | 'dims';

/** More files than this do not fit in a line to copy. */
const MAX_FILES = 50;

// eslint-disable-next-line no-control-regex -- matching control characters is the point
const CONTROL = /[\u0000-\u001f\u007f-\u009f]/;

/**
 * A file name as one word of a shell command. An agent runs the printed command as it stands, and the
 * name was chosen by whoever sent the file: inside single quotes `$(…)`, `;` and spaces are text.
 * A leading dash would read as a flag.
 */
export const shellQuote = (path: string): string =>
  `'${(path.startsWith('-') ? `./${path}` : path).replace(/'/g, `'\\''`)}'`;

/**
 * Exactly these files as arguments, or undefined when a line cannot carry them: too many, or a name
 * with a control character, which the output drops. Never their folder instead: a check skips
 * node_modules and the next command would not.
 */
const filesArgument = (files: readonly string[]): string | undefined =>
  files.length > MAX_FILES || files.some((file) => CONTROL.test(file)) ? undefined : files.map(shellQuote).join(' ');

/**
 * One line: how to fix defects of this kind in these files. Where a command does it, the command
 * ends the line, so nothing after it gets into the shell.
 *
 * @param flags - flags of the check itself, so that the second look is as strict as the first
 */
export const nextStep = (
  kind: DefectKind,
  files: readonly string[],
  flags: readonly string[] = [],
): string => {
  const names = filesArgument(files);
  switch (kind) {
    case 'faststart':
      return names === undefined
        ? 'faststart: run optikit video faststart on the files listed above, then put each result in place of its source'
        : `faststart: run this, then put each result in place of its source: optikit video faststart ${names} --out optimized`;
    case 'svg':
      return names === undefined
        ? 'svg: correct each file as its line says, then run the check again'
        : `svg: correct each file as its line says, then run: optikit svg check ${[names, ...flags].join(' ')}`;
    case 'name':
      return 'name: write the file again with --web-names, or rename it, and change every link to it';
    case 'dims':
      return 'dims: add width and height to the tag, or pass --skip dims when CSS sizes its box';
  }
};
