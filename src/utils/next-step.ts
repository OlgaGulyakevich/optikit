/** What a gate reports, and what each kind needs next. */
export type DefectKind = 'faststart' | 'svg' | 'name' | 'dims';

/** More files than this, and the command names what was checked instead. */
const MAX_FILES = 5;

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
 * The files as arguments. A long list, or a name the output cannot carry (it drops control
 * characters), gives way to the inputs of the check: never to a wider folder, which could be the
 * whole project. Undefined when those cannot be printed either.
 */
const filesArgument = (files: readonly string[], inputs: readonly string[]): string | undefined => {
  const named = files.length > MAX_FILES || files.some((file) => CONTROL.test(file)) ? inputs : files;
  return named.some((path) => CONTROL.test(path)) ? undefined : named.map(shellQuote).join(' ');
};

/**
 * One line: how to fix defects of this kind in these files. Where a command does it, the command
 * ends the line, so nothing after it gets into the shell.
 *
 * @param inputs - what the check was given
 * @param flags - flags of the check itself, so that the second look is as strict as the first
 */
export const nextStep = (
  kind: DefectKind,
  files: readonly string[],
  inputs: readonly string[],
  flags: readonly string[] = [],
): string => {
  const names = filesArgument(files, inputs);
  switch (kind) {
    case 'faststart':
      return names === undefined
        ? 'faststart: rename the files (their names hold characters no command can carry), then use video faststart'
        : `faststart: run this, then put each result in place of its source: optikit video faststart ${names} --out optimized`;
    case 'svg':
      return names === undefined
        ? 'svg: correct each file as its line says, then check again'
        : `svg: correct each file as its line says, then run: optikit svg check ${[names, ...flags].join(' ')}`;
    case 'name':
      return 'name: write the file again with --web-names, or rename it, and change every link to it';
    case 'dims':
      return 'dims: add width and height to the tag, or pass --skip dims when CSS sizes its box';
  }
};
