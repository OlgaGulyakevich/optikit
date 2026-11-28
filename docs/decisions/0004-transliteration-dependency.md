# 0004: `--web-names` transliterates with `@sindresorhus/transliterate`

## Status
Accepted

## Date
2026-10-04

## Context
Files arrive from clients and designers with names in any script, with spaces, `#` and a letter stored in two encodings. `--web-names` turns them into names safe for a URL. A new runtime dependency is a commitment (`code-review.md`), so it had to earn its place.

## Decision
Use `@sindresorhus/transliterate`: zero dependencies, ESM, rules per language (German `ä → ae`, so `Zürich` becomes `zuerich`, as in `stadt-zuerich.ch`).

## Alternatives considered
### An own table
- For: no dependency.
- Against: covers what one person writes (Cyrillic, plus removed accents), not German, Czech, Polish or Nordic rules.
- Rejected: clients write in more languages than a table here would.

## Consequences
- One more runtime dependency, with none of its own.
- Names collide less, and a collision that does happen stops the command before anything is written.
