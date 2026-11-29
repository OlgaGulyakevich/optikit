import { z } from 'zod';
import { inputSchema } from '../../core/input.schema.js';

/** The kinds of defect `check` looks for; each can be switched off with `--skip`. */
export const CHECK_KINDS = ['faststart', 'svg', 'name', 'dims'] as const;
export type CheckKind = (typeof CHECK_KINDS)[number];

/** Validated config for `check` (argv boundary → SiteCheckConfig). */
export const siteCheckSchema = z.object({
  /** The folder the site serves (`public/`, `dist/`), a file, or a glob. */
  input: inputSchema,
  /** Kinds to leave out (`faststart,dims`). */
  skip: z
    .string()
    .transform((list) => list.split(',').map((kind) => kind.trim()).filter(Boolean))
    .pipe(z.array(z.enum(CHECK_KINDS)))
    .default([]),
  /** Print one JSON object instead of lines: for a script, a hook or an agent. */
  json: z.boolean().default(false),
});

export type SiteCheckConfig = z.infer<typeof siteCheckSchema>;
