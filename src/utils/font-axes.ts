/** Axes of a variable font and fixing ("pinning") them: pure logic, no IO. */

/** One axis from the font's `fvar` table. */
export type FontAxis = { tag: string; min: number; default: number; max: number };

/** Axis tag → the value it is fixed at, such as `{ ROND: 100 }`. */
export type AxisPins = Record<string, number>;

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
 * What each axis costs, heaviest first, and the flag that fixes the heaviest one. The weight axis
 * is not the one suggested: a page usually uses more than one weight.
 *
 * @param savings - axis tag → bytes the file loses when that axis alone is fixed at its default
 */
export const axesNote = (axes: readonly FontAxis[], savings: Readonly<Record<string, number>>): string => {
  const saved = ({ tag }: FontAxis) => savings[tag] ?? 0;
  const sorted = [...axes].sort((a, b) => saved(b) - saved(a));
  const list = sorted.map((axis, i) => {
    const weight = `${Math.round(saved(axis) / 1000)} KB`;
    return `${axis.tag} ${axis.min}–${axis.max} (${i === 0 ? `${weight} lighter without it` : weight})`;
  });
  const suggested = sorted.find(({ tag }) => tag !== 'wght') ?? sorted[0];
  const example = suggested ? ` If the design keeps one at a single value, fix it: --pin ${suggested.tag}=${suggested.default}` : '';
  return `axes: ${list.join(', ')}.${example}`;
};
