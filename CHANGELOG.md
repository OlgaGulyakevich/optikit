# Changelog

All notable changes to this project are documented here. Format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/); versioning follows [Semantic Versioning](https://semver.org/spec/v2.0.0.html) (while on `0.x`, a change to existing behaviour bumps the minor).

## [0.14.0] - 2026-12-20

### Added

- `img` takes a WebP as a source when it is named and a size is given: `optikit img "photos/*.webp" --widths 800,1600`. Before, a library of WebP masters got "No images found". Copies made from a WebP master instead of the JPG were up to 0.026 lower in SSIM on six photos; by eye, the grain is a little softer. A PNG or JPG of the same name is used in its place, and a folder is read as before, without its WebP.
- A WebP that is already small enough is copied byte for byte: a second pass at the same size only costs quality. One that carries EXIF, XMP or IPTC data is encoded again, so the place a photo was taken is not published.

### Changed

- `img photo.webp` with no size ends with exit 1 and says to add `--widths` or `--max`. It was a warning, "No images found", and exit 0.

## [0.13.0] - 2026-12-20

### Added

- `img --max <px>`: the longest side of the result, so a 6720 px camera photo does not ship at 6720 px. A smaller image is not enlarged. With `--retina` it is the size of `@2x`.
- `img --widths 800,1600,2400`: a file per width, and the `srcset` ready to paste for each format. On a phone 390 px wide with a 3x screen, Chrome took 67 KB of AVIF instead of the 330 KB of `@2x`.
- `video compress --av1`: a second file in AV1 beside the H.264 one, and the `<source>` pair to paste. On seven clips it was 8 to 93% lighter at the same look. Off by default; H.264 stays the file that plays everywhere.
- `font --pin ROND=100,opsz=14`: fixes axes of a variable font at one value. When two or more axes are left and the file is over 100 KB, the output now says what each axis weighs. A brand font with three axes went from 427 KB to 72 KB with two of them fixed.
- `og cover.svg`: a drawn cover becomes a PNG without a browser. The command warns about what would differ from one: an outside image, HTML inside the SVG, live text, a crop. `--size 1280x640` sets another size, for a photo too. An SVG is taken only when it is named, so `og <folder>` gives what it gave before.
- `check`, `svg check` and `video check` end with what to do next: for clips without faststart and for SVGs, the command to run, with the file names quoted for the shell. `check --json` gives the same lines as `next`, and the plugin hook passes them on.

### Changed

- Exit codes of `check`, `svg check` and `video check`: **2** for defects, **1** when the check could not be done (nothing found, a wrong flag, a file that could not be read). Both were 1, so CI could not tell a broken file from a broken setup. A script that stops on any non-zero code needs no change.

### Fixed

- `check` reported a file it had no right to read as "not valid SVG", and `video check` stopped at the first such file and never looked at the rest. Both now name the file as unread, report on the others and exit 1. `check --json` has an `unread` list.
- `icon audit --fix`: a `<title>` inside an inner group became the name of the whole icon. Only the icon's own `<title>` and `<desc>` are kept first now.
- `favicon`: the snippet linked `favicon.ico` with `sizes="any"`, and Chrome downloaded it next to the SVG. It now says `sizes="32x32"`, and Chrome 159 asks for the SVG alone. In a site that already has the snippet, change that one attribute.

### Security

- A small file made on purpose could hang a command for minutes: 250 KB of `<svg ` in `icon audit`, empty `<title/>` tags in `icon audit --fix`, unclosed `<img ` tags in `check`. The patterns that read them now take time in proportion to the file. Found by reading the three places the scan of 29.11.2026 did not reach.
- `font` does not trust the axis table of a font: a false record size made it read one axis 65535 times.

## [0.12.1] - 2026-12-15

### Fixed

- The skill now makes `@1x` and `@2x` the usual result for a photo, and the list to go through before finishing asks for both in `srcset`. An agent made the pair in only 3 of 6 runs: the flag stood in brackets, as an option. In three runs with the new text it made it every time.

## [0.12.0] - 2026-11-29

### Added

- `font`: a font file a client or a designer sends (TTF, OTF, WOFF) becomes woff2, optionally cut to `--subset latin,cyrillic` (also `latin-ext`, `cyrillic-ext`, `greek`), with `fonts.css` holding the `@font-face` rules read from the font itself. Inter, a 875 KB variable TTF, came out at 339 KB with every glyph and 123 KB with Latin and Cyrillic; its axes, OpenType features and licence text were kept. A font that marks itself as not embeddable gets a warning.
- `check`: one pass over the folder a site serves, reporting a clip that is not faststart, an SVG a screen reader would skip, a file or folder name that breaks a link, and an `<img>` or `<video>` in built HTML without `width` and `height`. Report only, exit 1 on any defect; `--skip` leaves kinds out, `--json` prints one object for scripts, hooks and agents.
- `svg check`: fails an `aria` reference to an id the file lacks, a name without `role="img"`, and `role="img"` without a name, except in an SVG hidden with `aria-hidden="true"`. An SVG with no name of its own passes by default, since icon sets are named where they are used; `--require-name` fails it.
- A Claude Code plugin: `/plugin install optikit --marketplace OlgaGulyakevich/optikit` brings the skills and a hook that runs `check` on each SVG, HTML page or clip the agent writes.
- `SECURITY.md`: how to report a vulnerability, and what optikit does with files.

### Fixed

- `font` run again into the same `--out` (Regular now, Bold next week) overwrote `fonts.css` and dropped the earlier rules. The rules already there are now kept, a font written again gets its rule replaced, and a `fonts.css` that optikit did not write stops the run before any font is converted.
- `check` found nothing when its path went through `..` or sat inside a hidden folder (a worktree under `.claude/`), and it never named a bad folder that held every file. Hidden folders and `node_modules` are now skipped only below the input, and folder names are judged from the input folder.
- With inputs from different top-level folders (`~/Library/Fonts` and `/System/Library/Fonts`), or relative and absolute paths mixed, outputs were written outside `--out`. They now stay under it, for every command, and so do inputs that climb through `..` to different depths (`../shared/logo.png hero.png`).
- A control character in a file name or in a font's name reached the terminal, and a newline in a font's name broke out of the CSS string in `fonts.css`. Both are now dropped or escaped.

### Security

- A run with `--out` pointing at the input folder (`trim icons --out icons`) overwrote the sources. An output that is the source file itself is now refused before anything is written, for every command.
- `svg`: a script that a text check cannot see (`<s:script>`, `srcdoc` inside `<foreignObject>`, `&#106;avascript:`) was removed by svgo and then copied back with the original, when the original was the smaller file. The decision now asks svgo's own parse, and the file is reported as stripped.
- Every command that writes followed a symbolic link already sitting in the output folder, so a cloned repository or a client's archive could overwrite a file outside `--out` (`optimized/a.svg -> ~/.zshrc`). A link at the output path, at a folder on the way to it, or at a relative `--out` itself (the default `optimized` can arrive as a link) is now refused before anything is written. An absolute `--out` is used as it resolves, which is the way round for a link that is the project's own (Laravel's `public/storage`); the error says so. The pass log of `video compress --max` moved out of the output folder into a temporary folder of its own.
- The plugin hook found `optikit` by its bare name, so a binary from the open project could still run without a prompt: through a relative or project folder on `PATH`, or through Volta, whose shim runs the project's own copy when the project lists optikit as a dependency. The hook now walks `PATH` itself, skips those folders, starts optikit outside the project, and hands it the same cleaned `PATH`, so optikit's `#!/usr/bin/env node` cannot find a project `node` either. The hook itself starts from `/`.
- Video commands handed ffmpeg file names as they were found, and ffmpeg reads a leading `scheme:` as a protocol: a folder named `file:` in a supplied tree made it read a file anywhere on the disk, and `http:` would open a connection. ffmpeg and ffprobe now get absolute paths, only the `file` protocol, a demuxer fixed by the extension (a `clip.mp4` that holds a playlist no longer opens), and no stdin. On Windows they were also looked up in the working folder before `PATH`, so a project could ship its own `ffmpeg.exe`; now only absolute `PATH` entries count.
- `favicon` (and every image command) opened the source by its path, so librsvg resolved an SVG's `<image href>` and `xi:include` against its folder: a logo could draw a neighbouring `.env` or photo into icons that get published. Sources are now read as bytes, which leaves an SVG nothing to resolve against.
- A folder given as input was walked through the symbolic links inside it, so `photos/more -> ~/Pictures` in a client's folder put the person's own photos into the output. Links met on the way are no longer followed; a file or folder named directly still is.
- A line feed in a file name let the rest of the name print as a line of its own, one that could pass for optikit's (`✓ all 40 icons centred`) or for a CI log command. Every line of a message after the first is now indented.
- commander's own errors (`too many arguments`, `unknown command`) echoed the arguments raw, so a file name brought in by an unquoted `*.png` could drive the terminal with escape sequences. They now pass the same filter as every other message, line feeds included.
- The plugin hook passed text from the checked SVG (the ids an `aria-*` attribute names) to the agent unquoted, followed by an instruction to fix, so a sentence planted in an id arrived as the plugin's own feedback. `svg check` now quotes each id with its quotes and backslashes escaped, cuts it at 32 characters and names at most three; the hook says that quoted parts come from the file, drops control characters and shows at most ten lines of 200 characters.

## [0.11.1] - 2026-11-29

### Fixed

- A clip stored with non-square pixels got a poster in the wrong proportions. A PAL 16:9 capture stores 720×576 and plays as 1024×576; its poster came out 720×576 and sat squashed over the video, and `--max-width 640` let it play about 910 wide. Pixels are now made square before the ceiling and in every poster frame, so the clip, its ceiling and its poster share one size.
- `video convert` without `--preset` still failed on an odd width or height: 0.11.0 rounded the sides only under a ceiling. They are now rounded in every encode.

### Changed

- The `optikit-video` skill names the choice between size and quality: `--max` when the person names a size limit, `--crf 23` when quality comes first (about twice the bytes of the default).

## [0.11.0] - 2026-11-29

0.10.0 was tagged but not published to npm; this release includes it.

### Added

- `video convert` and `video compress` take animated GIFs: as mp4 a 1.70 MB GIF became 202 KB, and it can be paused. `video poster` takes them too.
- Five decisions recorded in `docs/decisions/`, and a run with and without optikit in the README.
- Releases are staged from GitHub Actions with trusted publishing, so the package carries provenance and the repository holds no npm token.

### Changed

- **Vertical clips are capped at 1080p too.** The ceiling of `compress` and of the presets applied to the width only, so a vertical 2160×4096 phone clip came out 1920×3640 and 15.5 MB. It now caps the longer side: 1012×1920 and 5.3 MB. `--max-width` still caps the width. Posters and placeholders follow the same ceiling, so a poster matches its clip pixel for pixel.

### Fixed

- An unquoted glob failed: the shell expands `*.mp4` into many paths, and every command took one, so it stopped with "too many arguments". Every command but `favicon` now takes several inputs, each file found once.
- A clip with an odd width or height failed to encode: H.264 in yuv420p needs even sides. Both sides are now rounded to even numbers.
- `svg` broke accessible names. It removed `role="img"` and every other `role`, and it took the id off `<title id="t">` while leaving `aria-labelledby="t"`, which then pointed at nothing. Roles and every id an ARIA attribute refers to are now kept; unreferenced ids are still removed.

## [0.10.0] - 2026-11-28

### Changed

- Node 24 or later is required (was 22). Node 22 leaves support on 30 April 2027; CI runs on 24.
- The README, `--help` and the npm description say what the tool is for, in the same words: what frameworks leave to you, and the defects it catches.
- The README answers why to install it next to a framework, when not to, and how it differs from ffmpeg, sharp and svgo; it shows three defects with numbers and how to install it for CI. The full reference of flags moved to `docs/commands.md`.
- The fix that `video check` suggests now includes `--out`, so the repaired clip lands in the folder the page serves.

### Added

- Three skills for coding agents, one job each: `optikit` prepares images, favicons, SVG and placeholders, `optikit-video` prepares video and puts it behind a check in the build, `optikit-icons` centres icons by their visual weight. `optikit skill` lists them, `optikit skill <name>` prints one, and `optikit skill --install <folder of skills>` writes thin skills that read their instructions from the installed version, leaving a link or a skill someone else wrote as it is.
- `video convert` and `video compress` print the size before and after ("3.41 MB → 494 KB, 86% smaller"), `video poster` prints the size of the poster for the `<video>`'s `width` and `height`, and the contact sheet of `--candidates` says under which name to keep the chosen frame.
- A quick start in the README: a prompt that has a coding agent install optikit, connect the skills and note them in `AGENTS.md`, then three first tasks in plain words.
- `LICENSE` with the MIT text; the package said MIT but shipped without it.
- `.npmrc` refuses dependency versions younger than seven days, for work on optikit itself.

## [0.9.0] - 2026-11-04

### Added

- `placeholder` writes `placeholders.json` from images you already have (PNG, JPG, WebP, AVIF): a tiny inline image to show until each one arrives, and the ratio that holds its space. Same file and format as `video poster --placeholder`, for when there is no clip to take a frame from.

### Fixed

- Phone photos came out on their side. Encoders drop the EXIF rotation tag without turning the pixels, so a portrait JPEG lost its direction in WebP, JPEG, PNG, `og` and `favicon`, while AVIF stayed upright: one `<picture>` showed the photo two ways depending on the browser. The tag is now applied before encoding, and `@1x` scales from the width a person sees.
- `video poster --placeholder` no longer writes an empty `placeholders.json` when every clip failed.

## [0.8.0] - 2026-11-04

### Added

- `favicon --artwork` writes `media-artwork-512.png`, an opaque square for the iOS "Now Playing" card, and prints the Media Session snippet. An opaque `apple-touch-icon.png` does not settle that card: without artwork iOS picks a site icon on its own. Off by default.

## [0.7.0] - 2026-11-04

### Added

- `video poster --placeholder` writes `placeholders.json` next to the posters: a tiny inline image to show until the poster arrives, and the aspect ratio that holds the space. The default width is an eighth of the poster, where the frame is still recognisable, at 1–3 kB per clip. `--placeholder-width <px>` picks another size. A later run keeps earlier entries, and a file under that name that optikit did not write stops the command untouched.
- `favicon --background <hex>` picks the fill behind `apple-touch-icon.png`.
- `img --fast` encodes AVIF about twice as fast, for photos 2–3% heavier.

### Changed

- **`img --avif` writes much lighter files.** `--quality` used to reach the AVIF encoder as the same number as WebP, though the two scales only share their digits: AVIF at 85 came out up to 2.7x heavier than WebP. The number is now translated by a measured table, so 85 becomes AVIF quality 55, about 30–45% lighter than the WebP beside it. AVIF effort moves from 4 to 6.
- **`apple-touch-icon.png` is always opaque.** iOS shows transparency as white, so a rounded source got white corners on the home screen. The icon's own plate colour now continues into the corners; with no solid plate it goes on white, with a warning. The other icons keep their transparency.
- **`video check` exits 1 when nothing was found**, so a mistyped path in a build script no longer passes the gate.
- Output lines read `file: status` instead of using a long dash.

### Fixed

- Files and folders with parentheses in their names were not found: `"a (1).mp4"` was read as a glob group, and the command said "No files found". A path on disk now always wins over a pattern.
- One broken file stopped `img`, `og`, `trim` and the `video` commands, so every file after it was lost, and `img` did not say which one it was. They now name the file, finish the rest and exit 1 at the end.
- A second run over a folder processed the first run's output into `optimized/optimized/`. A directory run now skips `--out` when it sits inside the input.

### Security

- sharp 0.35.5 (CVE-2026-96889 in librsvg), zod 4.6.7 (GHSA-mrhx-c7xc-m3w5), source-map-js 1.2.2 (GHSA-68fv-2mgg-jv7q).

## [0.6.1] - 2026-10-05

### Fixed

- `icon audit` accepts `data-optical="none"` (or `"0"`) as a mark: left uncorrected on purpose. An icon beside text is aligned by the gap to the word, not by its centre; before, `"0"` was not recognised and the icon kept showing up as "to shift". Marked icons now read `left as drawn on purpose (none)`, and every marked icon reports its offset as `… off centre by design`.
- A blank `data-optical=" "` no longer counts as a mark (`Number(' ')` is `0` in JavaScript, and a typo must not pass for a decision).

## [0.6.0] - 2026-10-05

### Changed

- **`icon audit --amount` now defaults to `half`** (was `full`). The centre of mass is the upper bound of the correction, not the target: a static icon in a small badge is also judged by the gaps to the badge edges, and at `full` it looked over-shifted. Pass `--amount full` for rotating icons.

### Fixed

- **`icon audit --fix` no longer cuts off icons drawn edge to edge.** The shift moved the drawing past the canvas and the browser clipped it. When the drawing would not fit, the `viewBox` now grows and re-centres instead, and the report says how much smaller the icon renders in the same box.
- **The check after `--fix` can now fail.** It measured the already-clipped drawing and reported success. Icons are now measured on a canvas with a margin; a fix that cuts ink off or misses its target fails the command.

### Added

- `data-optical` mark: `--fix` writes `data-optical="half"` (or the strength used) on the root `<svg>`. Marked icons are reported as centred on purpose and never fixed twice. Add the mark by hand to an icon you tuned yourself.

## [0.5.0] - 2026-10-04

### Added

- `video poster`: a still frame per clip for `<video poster>`, as WebP. By default the whole clip is sampled in one decode pass and the sharpest well-exposed frame wins (the first frame is usually a fade or a blur). `--candidates <n>` writes `n` frames from across the clip plus a contact sheet with timecodes to pick from; `--at <time>` takes an exact moment.
- `--web-names` on every command that writes files (not `favicon`): output names become lowercase latin with no spaces or URL-breaking characters, from any language: Cyrillic, German (`ä → ae`), Czech, Polish, Nordic. Folders too; `@1x`/`@2x` kept. Both encodings of one letter give the same name. Two inputs that would collide stop the command before anything is written.

### Dependencies

- `@sindresorhus/transliterate`: transliteration with per-language rules, no dependencies of its own.

## [0.4.0] - 2026-10-03

### Fixed

- **Every mp4 from `video convert` and `video compress` is now faststart**: the index (`moov`) is written before the media data. Before, ffmpeg's default left it at the end, so a browser had to fetch the tail of the file before it could play, and each first play showed a loading spinner. With `--max`, the flag goes on the final pass.
- Invalid flags are reported one line per flag, named as typed (`✖ --quality: Too big: expected number to be <=100`), instead of a raw JSON dump.
- An absolute input path is printed as given. Before, it came out relative to the current directory, e.g. `../../../../private/tmp/…`.

### Added

- `video faststart`: moves the index to the front with a stream copy: no re-encode, no quality loss, seconds per clip. Each output is verified after writing.
- `video check`: reports whether each mp4/m4v/mov is faststart and exits non-zero if any is not, for CI and pre-build steps. Reads only atom headers; needs no ffmpeg.
- `icon audit`: finds icons whose ink is off the canvas centre (the eye centres mass, the browser centres the bounding box) and reports the gap in viewBox units and %. Report-only by default; `--fix` writes shifted copies with the translate baked into the paths by svgo and re-measures them. Options: `--amount full|half|<0–1>`, `--threshold <percent>`, `--same-as <file>` for state pairs.

## [0.3.0] - 2026-09-21

### Security

- **`optikit svg` now removes executable content by default**: `<script>` elements, `on*` event handlers and `javascript:` links. svgo does not do this on its own, so until now they passed straight through into files usually destined for a web page, where an inline `<script>` runs with the page's origin. Every affected file is named in the output; nothing is removed silently. This is a safe default, **not a sanitizer**: for SVG from an untrusted source, sanitize properly (e.g. DOMPurify) before putting it on a page.

### Added

- `--keep-scripts` flag for `optikit svg`, to keep interactive or animated SVGs intact.

### Changed

- `optikit svg` no longer stops the whole batch when one file fails to parse. The bad file is reported and skipped, the rest of the batch still runs, and the command exits non-zero so CI notices. Previously a single unparseable icon ended the run, leaving the remaining files silently untouched.
- Parse errors now name the file. svgo reports positions against a literal `<input>` placeholder, which said nothing about *which* of fifty icons was at fault.

### Fixed

- A stripped script could reappear in the output: the keep-smaller step copies the original back when optimization does not shrink the file, which would have undone the removal. Outputs whose content was altered for safety are now left alone.

- `optikit favicon` surfaces the same warning when it strips content from an SVG source.

### Dependencies

- `sharp` 0.35.2 → 0.35.4 and `svgo` 4.0.1 → 4.1.0, closing two high-severity advisories in the dependency tree. No vulnerabilities remain in runtime or dev dependencies.

## [0.2.0] - 2026-07-03

### Added

- `trim` command: crops transparent padding from PNG and WebP, with `--threshold`.
- CI workflow and package metadata (repository, homepage, bugs).

### Fixed

- `bin` path in `package.json` no longer carries a leading slash.

## [0.1.0] - 2026-06-24

### Added

- First release: `img` (WebP/AVIF, `@1x`/`@2x`), `og` (1200×630 covers), `video convert` / `video compress` (ffmpeg → mp4, `--max`), `svg` (svgo) and `favicon` (full set + `.ico` + manifest + `<link>` snippet).

[0.6.1]: https://github.com/OlgaGulyakevich/optikit/releases/tag/v0.6.1 [0.6.0]: https://github.com/OlgaGulyakevich/optikit/releases/tag/v0.6.0 [0.5.0]: https://github.com/OlgaGulyakevich/optikit/releases/tag/v0.5.0 [0.4.0]: https://github.com/OlgaGulyakevich/optikit/releases/tag/v0.4.0 [0.3.0]: https://github.com/OlgaGulyakevich/optikit/releases/tag/v0.3.0 [0.2.0]: https://github.com/OlgaGulyakevich/optikit/releases/tag/v0.2.0 [0.1.0]: https://github.com/OlgaGulyakevich/optikit/releases/tag/v0.1.0
