# Decisions

One file per choice that was expensive to undo, would surprise a reader without context, and had real alternatives. A changed decision gets a new record that replaces the old one; old records stay.

| # | Decision | Status |
| --- | --- | --- |
| [0001](0001-mp4-only-output.md) | Video output is always H.264 mp4, faststart | Accepted |
| [0002](0002-avif-quality-scale.md) | `--quality` is translated to AVIF's own scale | Accepted |
| [0003](0003-icon-audit-half-correction.md) | `icon audit --fix` applies half the correction by default | Accepted |
| [0004](0004-transliteration-dependency.md) | `--web-names` transliterates with `@sindresorhus/transliterate` | Accepted |
| [0005](0005-thin-skills.md) | Agent skills install as thin files that read the installed version | Accepted |
