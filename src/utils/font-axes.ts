/** Axes of a variable font and fixing ("pinning") them: pure logic, no IO. */

/** One axis from the font's `fvar` table. */
export type FontAxis = { tag: string; min: number; default: number; max: number };

/** Axis tag → the value it is fixed at, such as `{ ROND: 100 }`. */
export type AxisPins = Record<string, number>;

/** A tag `--pin` can take. */
const TAG = /^[A-Za-z0-9]{4}$/;

/** `ROND=100`: four characters of a tag (its case matters), then a number. */
const PIN = /^([A-Za-z0-9]{4})=(-?\d+(?:\.\d+)?)$/;

/** `ROND=100,opsz=14` → pins, or undefined when any part does not read or an axis comes twice. */
export const parsePins = (text: string): AxisPins | undefined => {
  const pins: AxisPins = {};
  for (const part of text.split(',')) {
    const [, tag, value] = PIN.exec(part.trim()) ?? [];
    if (tag === undefined || value === undefined || tag in pins) return undefined;
    pins[tag] = Number(value);
  }
  return pins;
};

/** Whether the letters come out slanted: a fixed `ital` or `slnt` axis decides, else the font itself. */
export const isItalic = (font: { italic: boolean }, pins: AxisPins | undefined): boolean => {
  const fixed = [pins?.['ital'], pins?.['slnt']].filter((value) => value !== undefined);
  return fixed.length === 0 ? font.italic : fixed.some((value) => value !== 0);
};

/**
 * Stop when a pin does not fit the font. HarfBuzz would cut an out-of-range value to the nearest
 * end without saying so, and the letters would come out different from what was asked for.
 *
 * @throws Error naming the axes the font has, or the range of the axis
 */
export const checkPins = (pins: AxisPins, axes: readonly FontAxis[]): void => {
  for (const [tag, value] of Object.entries(pins)) {
    const axis = axes.find((one) => one.tag === tag);
    if (!axis) throw new Error(`no axis "${tag}": this font has ${axes.map((one) => one.tag).join(', ')}`);
    if (value < axis.min || value > axis.max) {
      throw new Error(`${tag} goes from ${axis.min} to ${axis.max}, not ${value}`);
    }
  }
};

/**
 * The axes left in a font, heaviest first, and the flag that fixes one. The weight axis is the
 * last one suggested: a page usually uses more than one weight.
 *
 * @param savings - axis tag → bytes the file loses when that axis alone is fixed at its default;
 *   left out when there were too many axes to weigh
 */
export const axesNote = (axes: readonly FontAxis[], savings?: Readonly<Record<string, number>>): string => {
  const saved = ({ tag }: FontAxis) => savings?.[tag] ?? 0;
  const sorted = [...axes].sort((a, b) => saved(b) - saved(a));
  const list = sorted.map((axis, i) => {
    const range = `${axis.tag} ${axis.min}–${axis.max}`;
    if (savings === undefined) return range;
    const weight = `${Math.round(saved(axis) / 1000)} KB`;
    return `${range} (${i === 0 ? `${weight} lighter without it` : weight})`;
  });
  const pinnable = sorted.filter(({ tag }) => TAG.test(tag));
  const suggested = pinnable.find(({ tag }) => tag !== 'wght') ?? pinnable[0];
  const example = suggested ? ` If the design keeps one at a single value, fix it: --pin ${suggested.tag}=${suggested.default}` : '';
  return `axes: ${list.join(', ')}.${savings === undefined ? ' Each adds weight.' : ''}${example}`;
};
