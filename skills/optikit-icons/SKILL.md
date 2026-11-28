---
name: optikit-icons
description: 'Find icons that look off-centre and correct them by their visual weight. Use when an icon looks shifted in a button, a badge or a circle though its box is centred (a play triangle, an arrow, a paper plane); when a set of icons is finished for a site; and when two state icons jump on toggle. Runs optikit icon audit.'
---

# optikit-icons

A browser centres an icon's box; the eye centres its ink. A play triangle centred by its box looks pushed left, because most of its mass sits near the flat side. `optikit icon audit` renders each SVG, finds the centre of mass and reports the gap from the centre of the canvas. Use it in place of nudging by eye or by padding: the number is measured, and the fix lives inside the SVG, so the icon is right wherever it is used.

## 1. Report first

In a project that has optikit as a dev dependency, write every command as `npx --no -- optikit …`; for a global install, `optikit …`. `--no` keeps npx from downloading and `--` keeps it from taking optikit's flags as its own: the bare name `optikit` on npm is someone else's package.

Run `optikit icon audit <dir or file>` before any fix. It changes nothing and gives one line per icon:

- `centred`: under the threshold (1% of the canvas by default; even-stroke chevrons land near 0.8%). Leave it.
- `shift`: a filled shape, safe to fix. The line says the shift it would apply.
- `check by eye`: the icon has strokes. Decorative lines count as mass, so the number can be off: show it to the person instead of fixing.
- `on purpose`: the SVG carries a `data-optical` mark. It is never fixed twice.

## 2. Decide what to fix

| The icon | Do | Why |
| --- | --- | --- |
| Static, in a button or a badge | `--fix` (half the correction, the default) | The centre of mass is the upper bound, not the target. In a small badge the eye also weighs the gaps to the edges, and a full correction looked over-shifted on a 36 px badge. |
| Turns (an accordion caret, an expand arrow) | `--fix --amount full` | It rotates around the centre of the canvas; a mass left off-centre swings in an arc. |
| A pair of states (play/pause, sound on/off) | `--fix --same-as <one of them>` | Fixed apart, the part they share would jump on toggle. |
| Beside text | no fix; add `data-optical="none"` to its root `<svg>` | There the eye measures the gap to the word, not the centre. |
| From a set aligned by its authors (Lucide, Phosphor, SF Symbols) | no fix | It would be corrected twice. |
| An illustration with rays or sparks | report only | Strokes pull the result off. |

## 3. Fix and read the result

1. `optikit icon audit <dir> --fix` writes corrected copies to `--out` (default `optimized/`); the sources stay as they were. The shift is baked into the path coordinates, so no `transform` is left behind, and `data-optical="half"` (or `full`) is written on the root, so the next audit leaves the icon alone.
2. When the drawing reaches the edge of its canvas, the shift would cut it off. The path is then left alone and the `viewBox` grows instead, and the line says how much smaller the icon renders in the same CSS box ("~8% smaller"). Tell the person that number: it may need a larger size in the CSS.
3. Every fixed file is measured again on a canvas with a margin. A fix that cuts ink off or misses the target fails the command; do not report it as done.
4. Ask the person to look at the corrected icon in its real place. A number cannot judge the gaps to the edge of a badge.

An icon the person tuned by hand: add `data-optical="half"` (or the strength they chose) to its root `<svg>`, so the audit stops flagging the remainder.

## Before you finish

| Check | Why |
| --- | --- |
| The report ran before any `--fix` | a set aligned by its authors gets corrected twice |
| Rotating icons got `--amount full`, state pairs `--same-as` | a swing in an arc, a jump on toggle |
| Icons beside text carry `data-optical="none"` | they are aligned to the word, not the centre |
| Every grown `viewBox` was reported with its percentage | the icon renders smaller in the same box |
| The person saw the result in the real badge | the formula is the upper bound |
