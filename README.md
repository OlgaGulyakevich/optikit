# optikit

[![npm](https://img.shields.io/npm/v/@gulyakevich/optikit?logo=npm&color=0A7EA4)](https://www.npmjs.com/package/@gulyakevich/optikit)
[![CI](https://github.com/OlgaGulyakevich/optikit/actions/workflows/ci.yml/badge.svg)](https://github.com/OlgaGulyakevich/optikit/actions/workflows/ci.yml)
[![Node](https://img.shields.io/badge/Node-%E2%89%A522-339933?logo=nodedotjs&logoColor=white)](https://nodejs.org)
[![TypeScript strict](https://img.shields.io/badge/TypeScript-strict-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Vitest](https://img.shields.io/badge/Vitest-6E9F18?logo=vitest&logoColor=white)](https://vitest.dev/)
[![License MIT](https://img.shields.io/badge/License-MIT-blue)](#license)

<p align="center">
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/cover-dark.svg">
  <img src="docs/cover-light.svg" width="640" alt="optikit: .jpg, .png, .mov and .svg go in, .avif, .webp, .mp4 and .svg come out">
</picture>
</p>

**Covers what frameworks leave to you: video, posters, favicons, SVG, icons. Catches defects before production.** A command-line tool for frontend developers. It runs in your terminal, in CI or through a coding agent, and adds no code to your bundle.

Built to automate what I kept doing by hand on my own projects.

## Why use this?

1. **It covers what the framework leaves to you.** Next.js and Astro optimize the images that go through their image component. Video, posters, favicons, SVG, icons, files in `public/` and CSS backgrounds stay yours to prepare. One CLI does all of it, in place of five tools and the ffmpeg flags you look up every time.
2. **It checks, it does not only compress.** `video check` fails the build on a clip that cannot start before it fully downloads. On a fast connection you never notice it; on a phone your visitors do. Commands also check their own output: an icon fix that would cut the drawing off fails instead of reporting success.
3. **A coding agent can run it.** Plain commands, one readable line per bad flag, and exit codes a build script can trust.

**When you don't need it:** for images that go through `next/image` or Astro's `<Image>`. The framework already makes WebP, AVIF and `srcset` there, so keep using it.

### Three defects it catches

**A clip with its index at the end.** In: an mp4 exported with ffmpeg defaults, its index (`moov`) at 1404 KB of 1406. Out: `video faststart` moves the index to the front without re-encoding, and `video check` fails the build if such a clip slips through. Would have broken: on a phone, the first play waits for the whole file.

**A portrait photo from a phone.** In: a JPEG stored landscape, with an EXIF tag that says "turn 90°". Out: upright WebP, AVIF and JPEG. Would have broken: encoders drop the tag without turning the pixels, so the photo lies on its side, and in a `<picture>` only the browsers that pick AVIF show it upright.

**A letter saved two ways.** In: `Zürich.mp4` from a Mac, where `ü` can be stored as `u` plus a separate mark. Out: `--web-names` gives `zuerich.mp4`. Would have broken: the name in your code looks the same and the server returns 404.

## Quick start

Paste this to your coding agent:

```text
Set up optikit in this project.

1. Check that Node 22 or later is installed.
2. Install @gulyakevich/optikit as a dev dependency with this project's
   package manager. If an install policy (a minimum release age, for one)
   blocks it, stop and ask me. Do not change the policy.
3. If the project has video, run `ffmpeg -version` and tell me if it is missing.
4. Run `npx --no -- optikit skill --install <your folder of skills>`
   (for Claude Code: ~/.claude/skills). Keep `--no`: it stops npx from
   downloading, and the bare name `optikit` on npm is another package.
5. Add to AGENTS.md or CLAUDE.md of this project: "Images outside the
   framework's image component, video, posters, favicons and SVG go through
   optikit. How: the optikit skills."
6. List the files in this project that optikit would prepare, and ask me
   before you run anything.
```

Then ask in your own words:

- "Turn the images in `public/` into WebP and AVIF, with `@2x`."
- "Make a poster for every `<video>` and add `video check` to the build."
- "Find the icons that look off-centre and fix them."

### By hand

```bash
npm install -g @gulyakevich/optikit
# or run once, without installing:
npx @gulyakevich/optikit --help
```

In a project, to run it in CI or before a build, add it as a dev dependency. Nothing from it reaches your bundle:

```bash
npm install -D @gulyakevich/optikit
```

```json
{
  "scripts": {
    "prebuild": "optikit video check public/video"
  }
}
```

### Skills for your agent

optikit comes with three skills, one job each, so an agent calls the one the task needs: `optikit` prepares images, favicons, SVG and placeholders for a site, `optikit-video` prepares video and puts it behind a check in the build, `optikit-icons` centres icons by their visual weight. Put them where your agent finds them (for Claude Code, `~/.claude/skills`):

```bash
optikit skill --install ~/.claude/skills       # installed globally
npx --no -- optikit skill --install ~/.claude/skills   # installed in the project; --no never downloads
```

It writes thin skills that read their instructions from the installed version, so they never drift from it when you update. `optikit skill <name>` prints the instructions themselves. A skill folder you wrote yourself, or a link, is left as it is.

### Requirements

- **Node.js ≥ 22**
- **ffmpeg** in your `PATH`, **only** for `video convert`, `compress`, `faststart` and `poster` (`ffmpeg -version` to check; macOS: `brew install ffmpeg`). Everything else, including `video check`, needs nothing beyond the npm install.

## Usage

### Get images ready for a site

```bash
optikit img ./assets --out ./public/img --avif     # WebP and AVIF; @1x and @2x from name@2x.png
optikit favicon logo.svg --out ./public            # every size, .ico, manifest, <link> snippet
optikit og cover.jpg                               # a 1200×630 share image
optikit svg ./icons --out ./public/icons           # smaller, scripts removed
optikit placeholder ./public/img --out ./src/data  # placeholders.json for images that load lazily
```

Add `--web-names` when the files come from people: names in any script, with spaces or `#`, become safe for a URL.

### Put video on a page

```bash
optikit video compress hero.mov --max 8mb     # web mp4 under 8 MB that plays from the first bytes
optikit video poster hero.mp4 --candidates 6  # six good frames and a contact sheet to choose from
optikit video check public/video              # exit 1 on a clip that waits for a full download
```

### Make icons look centred

```bash
optikit icon audit ./icons         # which icons look off, and by how much
optikit icon audit ./icons --fix   # corrected copies, half the correction by default
```

**Real numbers** (from the bundled `samples/`, default settings):

| Command | Input | Output |
| --- | --- | --- |
| `img --avif` | 2.35 MB `@2x` PNG photo | **83 KB** WebP · **53 KB** AVIF, 96% and 98% smaller |
| `video compress` | 19 MB 4K clip | **0.96 MB** default · **2.9 MB** with `--max 3mb` |

## How it works

Every command reads a file, a folder or a glob, writes to `--out`, and checks what it wrote before it reports it.

- **Sources are never modified.** Output goes to `--out` (default `optimized/`), mirroring the input's structure, ready to drop into your project.
- **keep-smaller:** for same-format re-encodes (SVG, `@2x` originals), if the optimized file isn't smaller than the source, the original is kept, so optimizing never makes a file worse.
- **Phone photos stay upright.** The EXIF rotation tag is applied before encoding, because encoders drop it without turning the pixels.
- **One bad file does not stop the batch.** It is named, the rest still run, and the command exits 1 at the end.
- **Safe to re-run.** A directory run skips the `--out` folder when it sits inside the input, so a second `optikit img .` does not process the first run's files.

#### `--web-names`: safe file names, any language

Every command that writes files (except `favicon`, whose names are fixed) takes `--web-names`:

```text
Crème brûlée.jpg           → creme-brulee.jpg
Präsentation Zürich.mov    → praesentation-zuerich.mov
Case#2 FINAL.svg           → case-2-final.svg
Café Menü/Brot Wähe.svg    → cafe-menue/brot-waehe.svg
hero@2x.png                → hero@2x.png   (already fine, unchanged)
```

A name that looks fine can still break on the web, and not only in Cyrillic:

- **one letter, two encodings**: `ü`, `ä`, `é` can be stored as one character or as a letter plus a separate mark. They look identical and differ byte for byte, so a link that reads right returns 404;
- **case**: `Hero.MP4` and `hero.mp4` are one file on macOS/Windows, two on a Linux server;
- **`#`, `?`, `%`, `&`, spaces, brackets**: `case#2.mp4` is a link to `case`.

Any script → latin (Cyrillic, German `ä → ae` as in `stadt-zuerich.ch`, Czech, Polish, Nordic…, via [`@sindresorhus/transliterate`](https://github.com/sindresorhus/transliterate)), lowercase, everything but `a–z 0–9 . _ - @` → `-`. Folders are renamed too; `@1x`/`@2x` survive. If two inputs would end up with the same name (`Zürich.mp4` and `zuerich.mp4`), the command stops **before** writing anything and lists the pairs. Off by default, so existing output names never change.

### Inside

TypeScript (`strict` + `noUncheckedIndexedAccess`), ESM, Node 22. Four engines (**sharp**, **ffmpeg** via `spawn`, **svgo**, **png-to-ico**) sit behind a single `Tool<Job>` contract (Strategy), resolved by a small Factory and driven by a uniform Command layer. Argv is validated at the boundary with **Zod**; pure logic (naming, bitrate, presets) is covered by **Vitest**.

See [docs/architecture.md](docs/architecture.md) for the full design: layers, type contracts and data flow.

### Quality & Engineering

- **TypeScript strict:** `strict` + `noUncheckedIndexedAccess`, ESM, no `any` in the codebase.
- **Validated at the boundary:** every command's argv goes through a **Zod** schema before any work starts, so bad input fails fast with a readable message instead of deep inside sharp/ffmpeg.
- **Tested where it matters:** Vitest on the logic: output naming (`@1x`/`@2x` rules), input paths (parentheses, brackets, Cyrillic, the output folder), EXIF rotation, 2-pass bitrate math, human size parsing (`3mb`), preset resolution, MP4 atom walking (incl. 64-bit sizes), centre-of-mass maths (a triangle balances at 1/3 of its height), poster frame scoring and timecodes, web names (incl. both encodings of one letter and name collisions), and the argv schemas. Sharp runs for real where pixels are the result: favicon corners, placeholders, phone photos, optical centring. ffmpeg stays out of the tests, because CI doesn't have it.
- **CI on every push and PR:** `lint → test → build` on Node 22, plus the input-path tests on Windows (GitHub Actions).
- **Publish gate:** `prepublishOnly` re-runs lint + tests + build, so a broken build can't reach npm.
- **Safe by design:** sources are never modified; **keep-smaller** means an "optimized" file is discarded if it isn't actually smaller than the original.

## What it doesn't do

- It does not replace the framework's image component. Images that go through `next/image` or Astro's `<Image>` already get WebP, AVIF and `srcset`.
- It writes files; the markup is yours. It makes `@1x` and `@2x`, not a ladder of widths for `srcset`.
- No GIF and no JPEG XL. A GIF animation belongs in a `<video>`; JPEG XL would need an external encoder, and wins only for old JPEGs without an original.
- Video needs ffmpeg on the machine; images, SVG, favicons and `video check` do not.

## Other approaches

### Next to your framework

| Task | Next.js / Astro | optikit |
| --- | --- | --- |
| Images through the image component: WebP, AVIF, sizes, `srcset` | yes | `img` can, but you don't need it here |
| Images in `public/` and CSS backgrounds | served as they are | `img`: WebP, AVIF, `@1x/@2x` |
| Loading placeholder | Next: a tiny blur for static imports | `placeholder`: an eighth-size image you can still recognise, for any image or video poster |
| OG image from a photo | Next draws one from JSX code | `og`: crops the photo to 1200×630 |
| Favicon set | you supply each file, the framework adds the `<link>` tags | `favicon`: every size, `.ico`, manifest and an opaque iOS icon from one SVG |
| Video: compress, convert | no | `video compress`, `video convert` |
| Video that starts before it fully downloads | no | `video faststart` fixes it, `video check` fails the build |
| Poster frame for `<video>` | no | `video poster`: the sharpest well-exposed frame, or a contact sheet to choose from |
| Icons that look centred | no | `icon audit`, by centre of gravity |
| File names from clients (Cyrillic, spaces, `#`) | no | `--web-names` |

### Next to single tools

| Tool | What it does | What optikit adds on top |
| --- | --- | --- |
| ffmpeg | anything with video, if you know the flags | presets, faststart on every encode, a 2-pass size budget, posters, a check for CI |
| sharp | the image engine optikit uses | the `@1x/@2x` pack, an AVIF quality that looks like the WebP beside it, phone photos upright by default, safe file names |
| svgo | optimizes SVG | removes scripts and event handlers by default, which svgo leaves in |

## Commands

All commands take an **input** (file, directory, or glob) and write to `--out` (default `optimized/`), **mirroring the input's sub-folder structure**. A path is looked up on disk first, so `"Review (2).mp4"` and `"take [3].mp4"` work as they are.

### `img`: raster images → WebP and AVIF

```bash
optikit img ./assets --out ./public/img
optikit img hero@2x.png --avif        # also emit AVIF variants
optikit img photo.png --retina        # treat a plain image as @2x
```

- Default output: **WebP** (quality 85); `--avif` adds AVIF alongside.
- Retina rules (from the `@1x`/`@2x` filename convention):
  - `*@2x.{png,jpg}` → 4-variant pack: `@1x` + `@2x` in the original format **and** WebP.
  - `*@1x.*` without a `@2x` sibling, or a plain file → WebP only.
  - `--retina` treats a plain image as `@2x` (downscale only, never upscaled).
- **`--quality` means one look across formats.** WebP and AVIF only share their numbers: at 85, AVIF came out up to 2.7x heavier than WebP on the samples. So the number is translated: 85 becomes AVIF quality 55, which looks the same and is about 30–45% lighter than the WebP next to it. The table comes from an SSIM match on sample photos, checked by eye.
- **AVIF effort is 6 of 9**, the knee of the curve: 2–3% lighter on photos than sharp's default 4, while 7 and 9 add almost nothing for far more time. `--fast` keeps 4, for about half the run time.
- Flags: `--out <dir>`, `--quality <1–100>`, `--avif`, `--fast`, `--retina`.

### `og`: Open Graph preview image

```bash
optikit og cover.png            # → cover-og.jpg (1200×630)
```

- Output: **1200×630 JPEG**, `cover` crop, suffix `-og`. Flags: `--out`, `--quality` (default 80).

### `video convert`: any video → web mp4

```bash
optikit video convert clip.mov                      # → clip.mp4 (H.264), resolution kept
optikit video convert clip.mov --preset desktop --mute
```

- Re-encodes any input (`.mov/.mkv/.webm/…`) to **web-friendly mp4 (H.264)**, keeping resolution.
- Output is **faststart** (see below).
- Flags: `--preset mobile|desktop`, `--crf <0–51>` (default 23), `--max-width <px>`, `--mute`, `--out`.

### `video compress`: shrink video for the web

```bash
optikit video compress hero.mp4                  # ≤1080p, web-tuned quality
optikit video compress hero.mp4 --preset mobile  # ≤720p
optikit video compress hero.mp4 --max 3mb        # hard size budget (2-pass)
```

- Default: caps to **≤1080p** at a web-leaning quality (CRF 28).
- `--max <size>` (e.g. `8mb`) targets a hard size budget via **2-pass** bitrate.
- Output is **faststart** (see below).
- Flags: `--preset`, `--crf`, `--max <size>`, `--max-width <px>`, `--mute`, `--out`.

> Real example: a 4K, 19 MB clip → **0.96 MB** (default) / **2.9 MB** (`--max 3mb`).

### `video faststart`: make an mp4 play from the first bytes, without re-encoding

```bash
optikit video faststart ./clips --out ./public/video
```

An mp4 has an index (the `moov` atom) that the player needs before the first frame. ffmpeg writes it **at the end** by default, so the browser has to fetch the tail of the file with a second request before it can start, and every first play shows a loading spinner. On a real 1.4 MB clip the index sat at 1404 KB of 1406.

- Moves the index to the front with a **stream copy** (`-c copy -movflags +faststart`): seconds, no quality loss, same codecs and container.
- For clips that are already compressed well. `convert` and `compress` do this on their own: every mp4 they write is faststart.
- Each output is re-read and verified before it is reported as done.

### `video check`: fail a build on a clip that isn't faststart

```bash
optikit video check ./public/video     # ✓ per file, exit 1 if any fails
```

- Reads only the atom headers (a few bytes per atom), so a large video costs nothing to check. Needs no ffmpeg.
- Exits **non-zero** when a file has its index after the media data. Put it in CI or a pre-build step, and a clip that would spin on first play never ships.
- Also exits non-zero when **nothing was found**: a typo in a build script must not switch the guard off.

### `video poster`: a still frame for `<video poster>`

```bash
optikit video poster ./clips                     # best frame per clip → clip-poster.webp
optikit video poster hero.mp4 --candidates 6     # 6 frames + a contact sheet to pick from
optikit video poster hero.mp4 --at 00:04.2       # exactly this moment
optikit video poster ./clips --placeholder       # + placeholders.json for the page
```

Without a poster the page shows an empty box until the first frame decodes; with one of the same aspect ratio, the space is filled from the first paint.

- **Default: automatic.** The first frame is usually the worst (fade from black, motion blur, nobody in shot yet), so the whole clip (5–95%) is sampled in one decode pass. Dark and blown-out frames are dropped, and the sharpest one left wins (variance of the Laplacian, a standard blur metric). Good for pipelines.
- **`--candidates <n>`** (2–12): the maths narrows it down, you choose. Writes `n` good frames from different parts of the clip (`clip-poster-1.webp` …) and a contact sheet with timecodes (`clip-posters.jpg`). Keep the one you like, or re-run with `--at`. A frame that is sharp is not always the one that sells: the open box beats the closed one, the smile beats mid-word.
- **`--at <time>`**: `4.2`, `00:04.2` or `00:00:04.2`.
- Output is WebP (quality 80), width capped at 1920 like `compress`, so poster and clip line up. Flags: `--at`, `--candidates`, `--placeholder`, `--placeholder-width`, `--max-width`, `--quality`, `--out`.

**`--placeholder`** covers the moment before the poster arrives. It writes `placeholders.json` next to the posters: a tiny inline image, and the ratio that holds the space so the page does not jump.

```json
{
  "hero-poster.webp": {
    "placeholder": "data:image/webp;base64,UklGRowHA…",
    "aspectRatio": 1.8972
  }
}
```

```html
<div class="clip" style="--ratio: 1.8972; --placeholder: url(data:image/webp;base64,…)">
  <video poster="/hero-poster.webp" muted playsinline></video>
</div>

<style>
  .clip { position: relative; aspect-ratio: var(--ratio); overflow: hidden; }
  .clip::before { content: ""; position: absolute; inset: -12px; background: center / cover var(--placeholder); filter: blur(6px); }
  .clip video { position: relative; width: 100%; height: 100%; object-fit: cover; }
</style>
```

- The default width is an eighth of the poster, 1–3 kB per clip. At that size a person and a gesture are still recognisable, while 16 px under `blur(32px)` is a coloured smudge. `--placeholder-width <px>` (8–512) picks another size.
- A later run for one new clip keeps the other entries, so the file can live in a repository.
- A `placeholders.json` that optikit did not write stops the command and stays untouched.
- Not available with `--candidates`: there is no final frame yet.
- For images you already have, with no clip to take a frame from, use [`placeholder`](#placeholder-inline-placeholders-for-images-you-already-have).

### `svg`: optimize SVG with svgo

```bash
optikit svg ./icons --out ./public/icons
optikit svg ./icons --keep-scripts          # keep interactive/animated SVGs intact
```

- Runs svgo's default preset (strips editor cruft, rounds coordinates). Typically **30–70% smaller**.
- **Executable content is removed by default**: `<script>`, `on*` handlers and `javascript:` links. svgo does not do this on its own, and an optimized SVG usually goes straight onto a page, where an inline `<script>` runs with the page's origin. Each affected file is named in the output, so nothing vanishes silently. Pass `--keep-scripts` if the SVG is meant to be interactive. This is a safe default, **not a sanitizer**: for SVG from an untrusted source, sanitize properly (e.g. DOMPurify) before putting it on a page.
- A file svgo cannot parse is reported by name and **skipped**; the rest of the batch still runs, and the command exits non-zero so CI notices.

### `favicon`: full favicon set from one image

```bash
optikit favicon logo.svg --out ./public
optikit favicon logo.svg --background "#c8ff00"
optikit favicon logo.svg --artwork          # + an opaque square for the iOS player card
```

Generates from a single source (SVG or a large square PNG):

```text
favicon.ico (multi-res)   favicon-16x16.png   favicon-32x32.png   favicon-48x48.png
apple-touch-icon.png      android-chrome-192x192.png   android-chrome-512x512.png
site.webmanifest          favicon-snippet.html
```

- An **SVG source** also yields a scalable `favicon.svg`.
- Prints (and saves) a ready-to-paste `<head>` snippet.
- **`apple-touch-icon.png` is always opaque.** iOS rounds the corners itself and shows transparency as white, so a rounded source gets white corners on the home screen. The icon's own plate colour continues into the corners. A logo with no solid plate goes on white, with a warning, and so does a plate with a see-through cut-out, because filling it would erase the logo. `--background <hex>` picks the colour.
- The other icons keep their transparency: browsers and desktop PWAs draw them as they are.
- **`--artwork`** is for pages with audio or video. iOS can pick a rounded site icon for its "Now Playing" card on its own, and then the white corners are back. The flag writes `media-artwork-512.png`, an opaque square with the same fill, under its own name because iOS caches icons by address. Set it when playback starts:

```js
video.addEventListener('play', () => {
  navigator.mediaSession.metadata = new MediaMetadata({
    title: document.title,
    artwork: [{ src: '/media-artwork-512.png', sizes: '512x512', type: 'image/png' }],
  });
});
```

### `trim`: crop transparent padding

```bash
optikit trim ./icons --out ./public/icons
optikit trim logo.png --threshold 50
```

- Trims transparent/empty padding from **PNG & WebP** (sharp `.trim()`), handy for Figma exports with extra whitespace around an icon.
- Default threshold **120** (aggressive, clears alpha "ghosts"); tune with `--threshold <0–255>`. Flags: `--out`, `--threshold`.

### `placeholder`: inline placeholders for images you already have

```bash
optikit placeholder ./public/posters --out ./src/data   # → src/data/placeholders.json
optikit placeholder hero.webp --width 32
```

Writes the same `placeholders.json` as `video poster --placeholder`, from PNG, JPG, WebP or AVIF. The page shows the tiny image until the real one arrives, and the ratio holds the space. The markup above works the same with an `<img>` in place of the `<video>`.

- Keys are paths relative to the input folder, with forward slashes: `hero.webp`, `works/clip.webp`. Run it on the files the page serves, so the keys match them.
- Point it at one format. A folder with `hero@1x.webp`, `hero@2x.webp` and `hero.avif` gets three entries for one picture, so use a glob: `"./public/img/*@2x.webp"`.
- The default width is an eighth of the image, counted from at most 1920 px. On 17 real video posters that was 1.1–3.2 kB each, 38 kB in total against 1 MB of posters. `--width <px>` (8–512) picks another size.
- Everything inlined lands in the page's HTML, so on a long list check the total the command prints.
- A later run keeps the other entries, and a `placeholders.json` that optikit did not write stops the command and stays untouched.

### Icon finishing

Not about file size, about geometry. These commands fix what the browser gets right by the ruler and the eye still reads as wrong.

#### `icon audit`: optical centring

```bash
optikit icon audit ./icons                       # report only
optikit icon audit ./icons --fix                 # write half-corrected copies to optimized/
optikit icon audit caret.svg --fix --amount full # rotating icon: full correction
optikit icon audit volume-off.svg --fix --same-as volume.svg
```

A browser centres an icon's **bounding box**; the eye centres its **ink**. A play triangle centred by its box looks pushed left, because most of its mass sits near the flat side. The audit renders each SVG, finds the centre of mass (pixel positions averaged, weighted by opacity), and reports the gap from the canvas centre, in viewBox units and in % of the canvas:

```text
✓ icons/ui/arrow-right.svg: centred (0.8%)
⚠ icons/marker/triangle.svg: ink off by x +0.00, y -1.00 (+0.00%, -3.57%) → shift translate(0 1)
⚠ icons/ui/volume.svg: ink off by x +1.13, y -0.00 (+4.05%, -0.00%); has strokes, check by eye
⚠ icons/ui/telegram.svg: ink off by x +1.28, y -0.43 (+9.11%, -3.61%) → shift translate(-0.64 0.22)
  would cut the drawing off, so grow the canvas to viewBox="0 -0.22 15.28 12" instead
  (renders ~8% smaller in the same box)
✓ icons/marker/triangle.svg: centred on purpose (half), 1.8% off centre by design   ← after --fix
✓ icons/ui/telegram.svg: left as drawn on purpose (none), 9.1% off centre by design
```

- **Report by default.** `--fix` writes corrected copies to `--out`; sources are never modified. The fix wraps the content in `translate()` and svgo bakes it into the path coordinates, so no `transform` is left behind: `M3.5 7.5H24.5L14 24Z` → `M3.5 8h21L14 24.5Z` (half of `translate(0 1)`).
- **Tight canvas.** When the shift would push the drawing past the canvas edge (an icon drawn edge to edge), the path is left alone and the `viewBox` grows and re-centres instead, so nothing gets cut off. In the same CSS box the icon then renders smaller, and the report says by how much.
- **Every fixed file is re-measured** on a canvas with a margin, so ink past the edge is visible to the check. A fix that cuts the drawing off, or lands the centre anywhere but the target, fails the command instead of reporting success.
- `--amount full|half|<0–1>`: how much of the correction to apply (default **`half`**). The centre of mass is the upper bound, not the target: a static icon in a small badge is also judged by the gaps to the badge edges, and at `full` it can look over-shifted. **Check the result by eye in the real badge.**
- **`data-optical` mark.** `--fix` writes `data-optical="half"` (or `full`, `0.75`…) on the root `<svg>`. A marked icon is reported as centred on purpose and is never fixed twice. Tuned an icon by hand? Add the mark yourself, and the audit leaves it alone instead of flagging the residual.
- **`data-optical="none"`** (or `"0"`): left uncorrected on purpose. For an icon **beside text**: there the eye measures the gap from the drawing to the word, not the centre, so the right correction is none. `--fix` never writes this mark, it is a decision you make by hand.
- `--threshold <percent>`: offsets below this are left alone (default `1`). Even-stroke chevrons land around 0.8%.
- `--same-as <file>`: apply one icon's shift to every input. For state pairs (play/pause, sound on/off): fixed separately, the shared part would jump on toggle.
- Verdicts: `centred` · `shift` (filled shape, safe to fix) · `check by eye` (has strokes: decorative lines count as mass, so the number may be off).

**Before you `--fix`:**

- **Rotating icons** (accordion caret, expand arrow): use `--amount full`. Rotation turns around the canvas centre; an off-centre mass swings in an arc.
- **Illustrations with decorative strokes** (rays, sparks): report only.
- **Sets already aligned by their authors** (Lucide, Phosphor, SF Symbols): don't fix, or you correct them twice.

### Presets (video resolution ceilings)

| Preset | Max width | Resolution |
| --- | --- | --- |
| `mobile` | 1280 px | 720p |
| `desktop` | 1920 px | 1080p |

Height is derived from the source aspect ratio; never upscaled.

## Roadmap

Ideas for later (not yet implemented):

- `gif2video`: convert GIFs to mp4 (much smaller files)
- interactive mode: prompt for missing arguments (`@inquirer/prompts`)

## License

MIT, see [LICENSE](LICENSE).

## Author

Built by [Olga Gulyakevich](https://github.com/OlgaGulyakevich), a frontend developer in Switzerland. [LinkedIn](https://www.linkedin.com/in/olga-gulyakevich/)
