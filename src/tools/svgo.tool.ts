import { readFile, writeFile } from 'node:fs/promises';
import { optimize } from 'svgo';
import type { Tool, ToolResult } from '../core/tool.js';
import { applyFixPlan, writeOpticalMark, type FixPlan } from '../utils/optical-center.js';

/** One svgo operation: read `input` SVG, optimize, write to `output`. */
export interface SvgoJob {
  input: string;
  output: string;
  /** Keep executable content instead of stripping it. Default: strip. */
  keepScripts?: boolean;
  /**
   * Optical centring from `icon audit --fix`: move the drawing (svgo bakes the
   * translate into the paths) or grow the canvas, then mark the file with the
   * strength used so the next audit knows it was centred on purpose.
   */
  opticalFix?: { plan: FixPlan; amount: number };
}

/**
 * A malformed SVG that svgo refused to parse, re-thrown with the file named.
 *
 * svgo reports positions against a literal `<input>` placeholder and never
 * mentions the source path, so in a batch of fifty icons its message leaves
 * nothing to search for. A raw `&` in `<title>Cats & Dogs</title>` is enough
 * to throw, and that is how design tools export.
 */
export class SvgParseError extends Error {
  constructor(
    readonly file: string,
    cause: unknown,
  ) {
    super(`${file}: ${detailOf(cause)}`, { cause });
    this.name = 'SvgParseError';
  }
}

/** svgo's own message with its uninformative `<input>:` prefix stripped. */
function detailOf(cause: unknown): string {
  const message = cause instanceof Error ? cause.message : String(cause);
  return message.replace(/^<input>:/, '');
}

/** What svgo's `removeScripts` plugin strips: script elements, event handlers, `javascript:` URLs. */
const EXECUTABLE = /<script[\s>]|\son[a-z]+\s*=|javascript:/i;

/**
 * Whether an SVG carries anything executable.
 *
 * Used only to tell the user what was removed — the actual removal is svgo's
 * job. Deliberately a cheap text check: this is a heads-up, not a sanitizer.
 */
export function hasExecutableContent(svg: string): boolean {
  return EXECUTABLE.test(svg);
}

/** ARIA attributes whose value is a list of ids, such as `aria-labelledby="title desc"`. */
const ARIA_ID_REFS = /\saria-(?:labelledby|describedby|details|controls|owns|flowto|activedescendant|errormessage)\s*=\s*(["'])(.*?)\1/gi;

/** Every id an ARIA attribute in the SVG points to. */
function ariaReferencedIds(svg: string): string[] {
  return [...svg.matchAll(ARIA_ID_REFS)].flatMap((match) => (match[2] ?? '').split(/\s+/).filter(Boolean));
}

/**
 * svgo's default preset, minus two things it does to accessibility.
 *
 * `removeUnknownsAndDefaults` drops every `role` (its `keepRoleAttr` is off by
 * default), so `role="img"` disappears. `cleanupIds` follows `url(#…)` and
 * `href` but not ARIA, so it strips the id off `<title id="t">` and leaves
 * `aria-labelledby="t"` pointing at nothing. Both reach a page unnoticed.
 */
export function optimizeSvg(source: string, strip: boolean): string {
  const preset = {
    name: 'preset-default',
    params: {
      overrides: {
        removeUnknownsAndDefaults: { keepRoleAttr: true },
        cleanupIds: { preserve: ariaReferencedIds(source) },
      },
    },
  } as const;
  return optimize(source, { plugins: strip ? [preset, 'removeScripts'] : [preset] }).data;
}

/**
 * Strategy implementation for SVG (svgo).
 *
 * In-process: read the SVG text, optimize, write the result. `removeScripts`
 * runs on top of the default preset unless the caller opts out — svgo does not
 * include it by default, and an optimized SVG usually goes straight onto a page.
 */
export class SvgoTool implements Tool<SvgoJob> {
  async run(job: SvgoJob): Promise<ToolResult> {
    const svg = await readFile(job.input, 'utf8');
    const strip = !job.keepScripts;
    const source = job.opticalFix
      ? writeOpticalMark(applyFixPlan(svg, job.opticalFix.plan), job.opticalFix.amount)
      : svg;

    let data: string;
    try {
      data = optimizeSvg(source, strip);
    } catch (cause) {
      throw new SvgParseError(job.input, cause);
    }

    await writeFile(job.output, data);

    const removed = strip && hasExecutableContent(svg);
    return {
      outputs: [job.output],
      notes: removed
        ? [`${job.input}: executable content removed. Pass --keep-scripts to preserve it.`]
        : undefined,
      // Without this, a keep-smaller fallback could copy the original back and
      // quietly return the script we just removed.
      preserveOutput: removed,
    };
  }
}
