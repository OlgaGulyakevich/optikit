import { z } from 'zod';
import { inputSchema } from '../../core/input.schema.js';

/**
 * Validated config for the `og` command. argv is untrusted input, so it is
 * parsed here on the runtime boundary; everything downstream uses `OgConfig`.
 */
export const ogSchema = z.object({
  /** Input file, directory, or glob to turn into og-images. */
  input: inputSchema,
  /** Output directory; the input's sub-structure is mirrored under it. */
  out: z.string().default('optimized'),
  /** Size of the result as typed, `1280x640`. Default: the Open Graph size, 1200×630. */
  size: z
    .string()
    .transform((text, context) => {
      const [, width, height] = /^([1-9]\d{1,3})[x×]([1-9]\d{1,3})$/.exec(text) ?? [];
      if (width !== undefined && height !== undefined) return { width: Number(width), height: Number(height) };
      context.addIssue({ code: 'custom', message: 'give width and height in pixels, such as 1280x640' });
      return z.NEVER;
    })
    .default({ width: 1200, height: 630 }),
  /** JPEG quality (1–100). CLI passes strings, so it is coerced. */
  quality: z.coerce.number().int().min(1).max(100).default(80),
  /** Rename outputs to safe web names (any language → latin, lowercase, no spaces). */
  webNames: z.boolean().default(false),
});

/** Type derived from the schema — single source of truth for the parsed config. */
export type OgConfig = z.infer<typeof ogSchema>;
