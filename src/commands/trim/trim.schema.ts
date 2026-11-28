import { z } from 'zod';
import { inputSchema } from '../../core/input.schema.js';

/** Validated config for the `trim` command (argv boundary → TrimConfig). */
export const trimSchema = z.object({
  /** Input file, directory, or glob (PNG/WebP). */
  input: inputSchema,
  /** Output directory; input sub-structure is mirrored under it. */
  out: z.string().default('optimized'),
  /** Trim threshold — higher = more aggressive (kills Figma alpha "ghosts"). */
  threshold: z.coerce.number().min(0).default(120),
  /** Rename outputs to safe web names (any language → latin, lowercase, no spaces). */
  webNames: z.boolean().default(false),
});

export type TrimConfig = z.infer<typeof trimSchema>;
