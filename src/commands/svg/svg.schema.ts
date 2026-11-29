import { z } from 'zod';
import { inputSchema } from '../../core/input.schema.js';

/** Validated config for the `svg` command (argv boundary → SvgConfig). */
export const svgSchema = z.object({
  /** Input file, directory, or glob. */
  input: inputSchema,
  /** Output directory; input sub-structure is mirrored under it. */
  out: z.string().default('optimized'),
  /**
   * Keep `<script>`, `on*` handlers and `javascript:` links instead of stripping
   * them. Off by default: SVGs usually go straight onto a page, and an optimizer
   * that quietly passes executable content through is a bad default.
   */
  keepScripts: z.boolean().default(false),
  /** Rename outputs to safe web names (any language → latin, lowercase, no spaces). */
  webNames: z.boolean().default(false),
});

export type SvgConfig = z.infer<typeof svgSchema>;

/** Validated config for `svg check` (argv boundary → SvgCheckConfig). */
export const svgCheckSchema = z.object({
  /** Input file, directory, or glob. */
  input: inputSchema,
  /**
   * Fail an SVG that has no name of its own and is not marked decorative. Off by default: an
   * icon set is usually named or hidden where each icon is used, not in the file.
   */
  requireName: z.boolean().default(false),
});

export type SvgCheckConfig = z.infer<typeof svgCheckSchema>;
