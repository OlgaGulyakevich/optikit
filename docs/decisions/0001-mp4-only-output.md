# 0001: Video output is always H.264 mp4, faststart

## Status
Accepted. Its rejection of AV1 is replaced by [0006](0006-av1-beside-h264.md).

## Date
2026-06-24 (faststart on every encode since 2026-10-03)

## Context
Video goes to websites built by one developer or a small team. Every clip has to play in every browser a client's customer uses, start before it fully downloads, and stay one file that is easy to reason about.

## Decision
`video convert` and `video compress` take any input (`.mov`, `.mkv`, `.webm`, …) and always write H.264 in mp4 with `-movflags +faststart`. There is no `--format` flag and one quality knob (CRF 0–51).

## Alternatives considered
### WebM (VP9) next to mp4
- For: smaller files at the same quality in Chromium and Firefox.
- Against: two files per clip, two `<source>` elements, and the mp4 is still needed for Safari.
- Rejected: the saving does not pay for a second file in every project.

### AV1
- For: the smallest files.
- Against: slow to encode, and a fallback is still needed where it does not play.
- Rejected for now: same reason as WebM, with a slower build.

## Consequences
- One file per clip, playable everywhere, and `video check` has one container to verify.
- Files are larger than VP9 or AV1 would give. Revisit when one modern codec plays everywhere the sites are used.
