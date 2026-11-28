# 0003: `icon audit --fix` applies half the correction by default

## Status
Accepted

## Date
2026-10-05

## Context
`icon audit` moves an icon's ink to the centre of mass of the drawing. On a real site, the full correction made a paper-plane icon in a 36 px badge look pushed the other way: the eye also weighs the gaps to the edges of a small badge.

## Decision
`--amount half` is the default. `--amount full` is for icons that rotate around the canvas centre. `--fix` writes `data-optical="half"` on the root `<svg>`, so a fixed icon is never corrected twice; `data-optical="none"` marks an icon left as drawn on purpose, such as one beside text.

## Alternatives considered
### Full correction by default
- For: the measured centre of mass, no judgement in the number.
- Against: looked over-shifted in the real badge.
- Rejected: a default that moves pixels has to be checked by eye in place, and this one failed that check.

### A strength chosen per icon by its size
- For: closer to how the eye works.
- Against: the badge size is in the CSS, not in the SVG, so the tool cannot see it.
- Rejected: half is a safe start, and the mark lets a person set another strength by hand.

## Consequences
- Fixed icons may still measure a little off centre; the report says "centred on purpose (half)".
- Rotating icons need `--amount full`, and the help and the skill say so.
