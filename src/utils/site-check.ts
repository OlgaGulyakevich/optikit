/**
 * Rules of `optikit check` that need no engine: pure string logic, no IO.
 */

/** What breaks a file name on the web, in the order it is reported. */
const NAME_RULES: readonly { test: (name: string) => boolean; reason: (name: string) => string }[] = [
  { test: (name) => /\s/.test(name), reason: () => 'a space in the name: links need %20, and one typed by hand breaks' },
  { test: (name) => name.includes('#'), reason: () => '"#" in the name cuts the URL short' },
  { test: (name) => name.includes('?'), reason: () => '"?" in the name starts a query string' },
  { test: (name) => name.includes('%'), reason: () => '"%" in the name is read as an escape' },
  {
    // eslint-disable-next-line no-control-regex -- ASCII is the safe set
    test: (name) => /[^\u0000-\u007f]/.test(name),
    reason: (name) => {
      // eslint-disable-next-line no-control-regex -- ASCII is the safe set
      const letter = /[^\u0000-\u007f]/.exec(name.normalize('NFC'))?.[0] ?? '';
      return `a letter outside ASCII ("${letter}"): it can be stored two ways that look the same, and the link 404s`;
    },
  },
];

/**
 * Why a file or folder name breaks on the web, or nothing when it does not. Upper case is not
 * reported: it only breaks when a link spells the name differently, and that is in the markup.
 */
export const unsafeNameReason = (name: string): string | undefined =>
  NAME_RULES.find((rule) => rule.test(name))?.reason(name);

/**
 * An opening `<img>` or `<video>` tag. Attribute values may hold `>` and `<` only inside quotes. The
 * number of parts is bounded, so a page made of unclosed tags cannot send each one to the end of
 * the file. A quoted value is one part and so is a run of anything else, whatever its length; the
 * run is taken whole, `(?=(…))\2`, because split in every possible way it would never end.
 */
const MEDIA_TAG = /<(img|video)\b(?:(?=([^<>"']+))\2|"[^"]*"|'[^']*'){0,1000}>/gi;

/** `name` as an attribute of the tag: preceded by whitespace, followed by `=`, outside quoted values. */
const hasAttr = (tag: string, name: string): boolean =>
  new RegExp(`\\s${name}\\s*=`, 'i').test(tag.replace(/"[^"]*"|'[^']*'/g, '""'));

const MAX_TAG = 80;

/**
 * The `<img>` and `<video>` tags in built HTML that lack `width` or `height`. Without both the
 * browser cannot reserve the space, and the page jumps when the file arrives. Long tags are cut.
 */
export const elementsWithoutSize = (html: string): string[] =>
  [...html.matchAll(MEDIA_TAG)]
    .map((match) => match[0])
    .filter((tag) => !hasAttr(tag, 'width') || !hasAttr(tag, 'height'))
    .map((tag) => (tag.length > MAX_TAG ? `${tag.slice(0, MAX_TAG)}…` : tag));
