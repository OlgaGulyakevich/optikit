# 0006: An AV1 file beside the H.264 one, when asked for

## Status
Accepted. Replaces the part of [0001](0001-mp4-only-output.md) that rejected AV1; the rest of 0001 stands: H.264 mp4 is the default and the fallback, and every file is faststart.

## Date
2026-12-20

## Context
0001 turned AV1 down without a measurement: slow to encode, and a fallback is still needed. Both are true. What was missing is how much a visitor saves. Seven clips, 6 seconds each, no sound, at the size `compress` writes; VMAF is a score of how close the picture looks to the source, out of 100.

| Clip | H.264, CRF 28 | AV1, CRF 45 | Lighter by | VMAF, H.264 → AV1 |
| --- | --- | --- | --- | --- |
| landscape 1 | 859 KB | 300 KB | 65% | 89.0 → 91.0 |
| landscape 2 | 834 KB | 271 KB | 68% | 85.9 → 85.1 |
| phone, portrait, a person talking | 1853 KB | 840 KB | 55% | 70.5 → 71.6 |
| phone, portrait, a parcel opened | 1577 KB | 811 KB | 49% | 71.6 → 73.5 |
| interface on screen, 60 frames | 203 KB | 186 KB | 8% | 91.7 → 95.6 |
| motion graphics | 580 KB | 400 KB | 31% | 82.8 → 84.7 |
| dark gradient | 136 KB | 10 KB | 93% | 94.9 → 92.8 |

Frames of the phone clips and the gradient were compared by eye: small print a touch softer in AV1, flat ground cleaner. Encoding took 1.2 to 5 times as long as H.264 on a four-core laptop.

## Decision
`video compress --av1` writes `hero.av1.mp4` beside `hero.mp4` and prints the two `<source>` elements, AV1 first, with the `codecs` value read from the file. It is off by default. CRF 45 is fixed, as the match for the default quality, so the flag does not go with `--crf` or `--max`. An AV1 file that comes out no lighter is removed. An ffmpeg without the encoder stops the run before any encoding.

Checked on one page with the pair: Chrome 159 and Firefox play the AV1 file; Safari 26.6 on a computer without AV1 decoding goes straight to the H.264 one and downloads nothing else.

## Alternatives considered
### AV1 by default
- For: the saving without knowing the flag.
- Against: every existing run would get slower and write a second file, and a page that has only a `src` gains nothing from it.
- Rejected.

### AV1 alone
- For: one file.
- Against: Safari plays it only where the chip decodes it.
- Rejected: part of the visitors would see no video.

## Consequences
- Two files per clip for those who ask, and a `<video>` with `<source>` elements in place of `src`.
- `--crf` and `--max` stay H.264 only until someone needs them for AV1; that takes a measured scale, as for AVIF ([0002](0002-avif-quality-scale.md)).
