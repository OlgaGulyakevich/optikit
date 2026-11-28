# 0002: `--quality` is translated to AVIF's own scale

## Status
Accepted

## Date
2026-11-04

## Context
`img --avif` used to pass the same `--quality` number to WebP and AVIF. The two scales only share their digits: at 85, AVIF came out up to 2.7 times heavier than WebP on the sample photos, so the browsers that pick AVIF got the heaviest file.

## Decision
One `--quality` means one look across formats. The number is translated by a table measured with SSIM on sample photos and checked by eye: 50 → 35, 60 → 40, 70 → 45, 80 → 50, 85 → 55, 90 → 70, 95 → 80, interpolated between. AVIF effort is 6 of 9.

## Alternatives considered
### A separate `--avif-quality` flag
- For: explicit, no hidden mapping.
- Against: a person who changes `--quality` gets an AVIF that drifts from the WebP beside it, and the default still had to be chosen.
- Rejected: one knob that means the same everywhere is easier to use correctly.

### A higher effort instead
- For: smaller files without touching quality.
- Against: measured, effort 6, 7 and 9 gave 2–3% on photos for 3 to 8 times the time. libvips sets `speed = 9 − effort`, so sharp's default 4 is already avifenc's s5.
- Rejected as the fix; kept at 6, the knee of the curve.

## Consequences
- AVIF is now 30–45% lighter than the WebP beside it, and heavier in 0 of 44 measured cases.
- SSIM is not the verdict: on a fine-textured photo it asked for 70 where 55 looked the same. The table is a median, checked by eye at 85.
- Output of `img --avif` changed for every user (a minor version).
