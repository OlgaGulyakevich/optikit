import { optimize } from 'svgo';
import type { XastChild, XastElement, XastRoot } from 'svgo';

/** What `svg check` found in one file. */
export type SvgA11yResult =
  | { status: 'named' }
  | { status: 'decorative' }
  | { status: 'unnamed' }
  | { status: 'failed'; problems: string[] };

/** What to tell the person about an unnamed SVG when it has to carry its own name. */
export const UNNAMED_PROBLEM = 'no accessible name: add a <title> and role="img", or aria-hidden="true" if it is decorative';

/** ARIA attributes whose value is a list of ids. */
const ID_REF_ATTRS = [
  'aria-labelledby',
  'aria-describedby',
  'aria-details',
  'aria-controls',
  'aria-owns',
  'aria-flowto',
  'aria-activedescendant',
  'aria-errormessage',
] as const;

const isElement = (node: XastChild): node is XastElement => node.type === 'element';

const elementsIn = (node: XastElement): XastElement[] =>
  node.children.filter(isElement).flatMap((child) => [child, ...elementsIn(child)]);

/** Whether there is any text inside, at any depth. Stops at the first it meets. */
const hasText = (node: XastElement): boolean =>
  node.children.some((child) =>
    child.type === 'text' || child.type === 'cdata' ? child.value.trim() !== '' : isElement(child) && hasText(child),
  );

/** Parse with svgo's own parser, which throws on malformed XML; the output is discarded. */
const parse = (source: string): XastElement | undefined => {
  let root: XastElement | undefined;
  optimize(source, {
    plugins: [
      {
        name: 'optikit-read-tree',
        fn: (tree: XastRoot) => {
          root = tree.children.find(isElement);
          return null;
        },
      },
    ],
  });
  return root;
};

/**
 * How much of the ids a report quotes. An id is text from the file, and the plugin hook hands the
 * report to the agent: quoted and cut short, an id cannot carry a sentence that reads like an
 * instruction.
 */
const MAX_ID = 32;
const MAX_IDS = 3;

/**
 * Check one SVG for what a screen reader meets when it is inlined. Fails only what is wrong in
 * the file itself, however it is used: an ARIA reference to an id the file lacks, a name without
 * `role="img"` (some screen readers skip it), `role="img"` without a name. Named and decorative
 * (`aria-hidden="true"`, `role="presentation"`, `role="none"`) pass. An SVG with neither is
 * `unnamed`: fine when the page names or hides it where it is used, a defect when the file is
 * placed as is. The caller decides which.
 *
 * @throws when the file is not well-formed SVG
 */
export const checkSvgA11y = (source: string): SvgA11yResult => {
  const root = parse(source);
  if (root?.name !== 'svg') return { status: 'failed', problems: ['the root element is not <svg>'] };

  const all = [root, ...elementsIn(root)];
  // Reversed, so that of two elements with one id the first stays, as in a browser.
  const byId = new Map([...all].reverse().map((node) => [node.attributes.id, node] as const));
  const problems: string[] = [];

  for (const attr of ID_REF_ATTRS) {
    const missing = [
      ...new Set(all.flatMap((node) => (node.attributes[attr] ?? '').split(/\s+/).filter((id) => id && !byId.has(id)))),
    ];
    if (missing.length === 0) continue;
    // JSON quoting escapes a quote, a backslash and control characters, so an id cannot close it early.
    const shown = missing.slice(0, MAX_IDS).map((id) => JSON.stringify(`#${id.length > MAX_ID ? `${id.slice(0, MAX_ID - 1)}…` : id}`));
    const rest = missing.length - shown.length;
    const list = `${shown.join(', ')}${rest > 0 ? ` and ${rest} more` : ''}`;
    problems.push(`${attr} points to ${list}, which ${missing.length === 1 ? 'is' : 'are'} not in the file`);
  }

  const { role, 'aria-hidden': hidden, 'aria-label': label, 'aria-labelledby': labelledBy } = root.attributes;
  const decorative = hidden === 'true' || role === 'presentation' || role === 'none';

  const title = root.children.filter(isElement).find((child) => child.name === 'title');
  // Each id once: repeated thousands of times, it would be read as many times.
  const labelled = [...new Set((labelledBy ?? '').split(/\s+/))].map((id) => byId.get(id));
  const named = (label ?? '').trim() !== '' || [title, ...labelled].some((node) => node !== undefined && hasText(node));

  if (!decorative && named && role !== 'img') {
    problems.push('it has a name but no role="img": add role="img" to the root <svg>, or screen readers may skip it');
  }
  if (!decorative && role === 'img' && !named) problems.push('it has role="img" but no name: add a <title> or aria-label');

  if (problems.length > 0) return { status: 'failed', problems };
  if (decorative) return { status: 'decorative' };
  return named ? { status: 'named' } : { status: 'unnamed' };
};
