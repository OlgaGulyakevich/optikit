import { sep } from 'node:path';

/** Forward slashes on every OS: glob patterns need them, and `commonBaseDir` splits on them. */
export const toPosixPath = (path: string, separator: string = sep): string =>
  separator === '/' ? path : path.split(separator).join('/');
