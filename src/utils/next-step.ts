import { commonBaseDir } from './naming.js';

/** What a gate reports, and what each kind needs next. */
export type DefectKind = 'faststart' | 'svg' | 'name' | 'dims';

/** More files than this, and the command names their folder instead. */
const MAX_FILES = 5;

// eslint-disable-next-line no-control-regex -- matching control characters is the point
const CONTROL = /[\u0000-\u001f\u007f-\u009f]/;

/**
 * A file name as one word of a shell command. An agent runs the printed line as it stands, and the
 * name was chosen by whoever sent the file: inside single quotes `$(…)`, `;` and spaces are text.
 * A leading dash would read as a flag.
 */
export const shellQuote = (path: string): string =>
  `'${(path.startsWith('-') ? `./${path}` : path).replace(/'/g, `'\\''`)}'`;

const filesArgument = (files: readonly string[]): string =>
  files.length > MAX_FILES || files.some((file) => CONTROL.test(file))
    ? shellQuote(commonBaseDir(files))
    : files.map(shellQuote).join(' ');

/** One line: how to fix defects of this kind in these files, with a command where one exists. */
export const nextStep = (kind: DefectKind, files: readonly string[]): string => {
  switch (kind) {
    case 'faststart':
      return `faststart: optikit video faststart ${filesArgument(files)} --out optimized (then put each result in place of its source)`;
    case 'svg':
      return `svg: correct each file as its line says, then optikit svg check ${filesArgument(files)}`;
    case 'name':
      return 'name: write the file again with --web-names, or rename it, and change every link to it';
    case 'dims':
      return 'dims: add width and height to the tag, or pass --skip dims when CSS sizes its box';
  }
};
