import { z } from 'zod';
import { inputSchema } from '../../core/input.schema.js';
import { SUBSET_NAMES } from '../../utils/unicode-subsets.js';

/** Validated config for the `font` command (argv boundary → FontConfig). */
export const fontSchema = z.object({
  /** Input file, directory, or glob (TTF, OTF, WOFF, WOFF2). */
  input: inputSchema,
  /** Output directory; input sub-structure is mirrored under it. */
  out: z.string().default('optimized'),
  /** Keep only these character subsets (`latin,cyrillic`). Absent: every glyph is kept. */
  subset: z
    .string()
    .transform((list) => list.split(',').map((name) => name.trim()).filter(Boolean))
    .pipe(z.array(z.enum(SUBSET_NAMES)).min(1))
    .optional(),
  /** Rename outputs to safe web names (any language → latin, lowercase, no spaces). */
  webNames: z.boolean().default(false),
});

export type FontConfig = z.infer<typeof fontSchema>;
