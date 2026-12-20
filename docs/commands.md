# optikit commands

The full reference: every command with its flags, defaults and why they are set that way. The [README](../README.md) has the short version.

All commands take **one or more inputs** (files, directories or globs; an unquoted `*.mp4` works too, `favicon` takes one image) and write to `--out` (default `optimized/`), **mirroring the input's sub-folder structure**. A path is looked up on disk first, so `"Review (2).mp4"` and `"take [3].mp4"` work as they are.

## `img`: raster images → WebP and AVIF

```bash
optikit img ./assets --out ./public/img
optikit img hero@2x.png --avif        # also emit AVIF variants
optikit img photo.png --retina        # treat a plain image as @2x
optikit img ./camera --max 2400       # longest side at most 2400 px
optikit img hero.jpg --widths 800,1600,2400 --avif   # a file per width, and the srcset
optikit img "photos/*.webp" --widths 800,1600        # smaller copies of WebP masters
```

- Default output: **WebP** (quality 85); `--avif` adds AVIF alongside.
- Retina rules (from the `@1x`/`@2x` filename convention):
  - `*@2x.{png,jpg}` → 4-variant pack: `@1x` + `@2x` in the original format **and** WebP.
  - `*@1x.*` without a `@2x` sibling, or a plain file → WebP only.
  - `--retina` treats a plain image as `@2x` (downscale only, never upscaled).
- **`--max <px>` caps the longest side**, so a 6720 px camera photo does not ship at 6720 px. A smaller image is not enlarged. With `--retina` it is the size of `@2x`, and `@1x` is half of it.
- **`--widths <list>` writes a file per width** (`hero-800.webp`, `hero-1600.webp`) and prints the `srcset` for each format. Widths above the source are not made by enlarging: the source width takes their place. Of `hero.png` and `hero@2x.png` only the larger is taken, since the width replaces the density in the name. It does not go together with `--retina` or `--max`, which set the size another way.
- **Which of the two:** a picture whose width follows the screen (a hero, a photo in an article) wants `--widths`; one that has the same size everywhere (an avatar, a logo) wants `--retina`. With `1x, 2x` the browser looks only at how sharp the screen is, so every phone takes the large file. Measured on one photo shown across a 390 px phone with a 3x screen: 330 KB of AVIF with `@1x/@2x`, 67 KB with `--widths 800,1600,2400` (Chrome 159; Safari 26.6 chooses the same way).
- **A WebP is a source when it is named and a size is given** (`--widths` or `--max`). In a folder it is skipped, because it is usually the result of an earlier run. A PNG or JPG of the same name is used in its place: that is the original. A WebP already small enough is copied as it is, unless it carries EXIF, XMP or IPTC data, which is never published. An animated WebP is refused, since only its first frame would be left. When you still have the JPG, start from it: on six photos the copies made from a WebP master were up to 0.026 lower in SSIM.
- **`--quality` means one look across formats.** WebP and AVIF only share their numbers: at 85, AVIF came out up to 2.7x heavier than WebP on the samples. So the number is translated: 85 becomes AVIF quality 55, which looks the same and is about 30–45% lighter than the WebP next to it. The table comes from an SSIM match on sample photos, checked by eye.
- **AVIF effort is 6 of 9**, the knee of the curve: 2–3% lighter on photos than sharp's default 4, while 7 and 9 add almost nothing for far more time. `--fast` keeps 4, for about half the run time.
- Flags: `--out <dir>`, `--quality <1–100>`, `--avif`, `--fast`, `--retina`, `--max <px>`, `--widths <list>`.

## `og`: Open Graph preview image

```bash
optikit og cover.png                     # → cover-og.jpg (1200×630)
optikit og cover.svg                     # a drawn cover → cover-og.png
optikit og cover.svg --size 1280x640     # the size GitHub wants
```

- A photo (PNG, JPG) becomes a **1200×630 JPEG**, `cover` crop, suffix `-og`.
- **An SVG becomes a PNG**, because JPEG smears the edges of type and flat colour. It is drawn without a browser, at the target size, on white where it is transparent: networks put a transparent preview on a ground of their own.
- An SVG is taken only when it is named, as a file or by a pattern that says svg (`cover.svg`, `"covers/*.{svg,png}"`). In a folder it is skipped, so the icons beside your photos do not turn into previews.
- ⚠ for what would come out different from the browser: anything from another file (an image, a symbol from a sprite, a style) and HTML in `<foreignObject>` are left out, live text is drawn with the fonts of this computer (turn it into paths to be sure). ⚠ also when the crop cuts a drawn cover.
- Flags: `--size <WxH>` (default `1200x630`), `--quality` (JPEG, default 80), `--out`.

## `video convert`: any video → web mp4

```bash
optikit video convert clip.mov                      # → clip.mp4 (H.264), resolution kept
optikit video convert clip.mov --preset desktop --mute
```

- Re-encodes any input (`.mov/.mkv/.webm/…`, and animated GIFs) to **web-friendly mp4 (H.264)**, keeping resolution.
- Output is **faststart** (see below).
- Flags: `--preset mobile|desktop`, `--crf <0–51>` (default 23), `--max-width <px>`, `--mute`, `--out`.

## `video compress`: shrink video for the web

```bash
optikit video compress hero.mp4                  # ≤1080p, web-tuned quality
optikit video compress hero.mp4 --preset mobile  # ≤720p
optikit video compress hero.mp4 --max 3mb        # hard size budget (2-pass)
optikit video compress hero.mp4 --av1            # + hero.av1.mp4, lighter where it plays
```

- Default: caps to **≤1080p** at a web-leaning quality (CRF 28).
- `--max <size>` (e.g. `8mb`) targets a hard size budget via **2-pass** bitrate.
- **`--av1` adds an AV1 file beside the H.264 one** and prints the `<source>` pair to paste, AV1 first. On seven clips it was 8 to 93% lighter at the same look, half the size or less on most camera footage ([the numbers](decisions/0006-av1-beside-h264.md)). Chrome and Firefox play it; a browser that cannot skips it and takes the H.264 file. Encoding takes 1.2 to 5 times as long, the page needs `<source>` elements in place of `src`, and an AV1 file that comes out no lighter is removed. It works at the default quality only, so not with `--crf` or `--max`, and needs an ffmpeg with `libsvtav1`.
- Output is **faststart** (see below).
- Flags: `--preset`, `--crf`, `--max <size>`, `--max-width <px>`, `--av1`, `--mute`, `--out`.

> Real example: a 4K, 19 MB clip → **0.96 MB** (default) / **2.9 MB** (`--max 3mb`).

## `video faststart`: make an mp4 play from the first bytes, without re-encoding

```bash
optikit video faststart ./clips --out ./public/video
```

An mp4 has an index (the `moov` atom) that the player needs before the first frame. ffmpeg writes it **at the end** by default, so the browser has to fetch the tail of the file with a second request before it can start, and every first play shows a loading spinner. On a real 1.4 MB clip the index sat at 1404 KB of 1406.

- Moves the index to the front with a **stream copy** (`-c copy -movflags +faststart`): seconds, no quality loss, same codecs and container.
- For clips that are already compressed well. `convert` and `compress` do this on their own: every mp4 they write is faststart.
- Each output is re-read and verified before it is reported as done.

## `video check`: fail a build on a clip that isn't faststart

```bash
optikit video check ./public/video     # ✓ per file, exit 2 if any fails
```

- Reads only the atom headers (a few bytes per atom), so a large video costs nothing to check. Needs no ffmpeg.
- Exits **2** when a file has its index after the media data, and prints the command that fixes those files. Put it in CI or a pre-build step, and a clip that would spin on first play never ships.
- Exits **1** when it could not check: nothing was found (a typo in a build script must not switch the guard off), or a file could not be read. See [exit codes](#exit-codes).

## `video poster`: a still frame for `<video poster>`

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

## `svg`: optimize SVG with svgo

```bash
optikit svg ./icons --out ./public/icons
optikit svg ./icons --keep-scripts          # keep interactive/animated SVGs intact
```

- Runs svgo's default preset (strips editor cruft, rounds coordinates). Typically **30–70% smaller**.
- **Executable content is removed by default**: `<script>`, `on*` handlers and `javascript:` links. svgo does not do this on its own, and an optimized SVG usually goes straight onto a page, where an inline `<script>` runs with the page's origin. Each affected file is named in the output, so nothing vanishes silently. Pass `--keep-scripts` if the SVG is meant to be interactive. This is a safe default, **not a sanitizer**: for SVG from an untrusted source, sanitize properly (e.g. DOMPurify) before putting it on a page.
- A file svgo cannot parse is reported by name and **skipped**; the rest of the batch still runs, and the command exits non-zero so CI notices.

## `svg check`: fail a build on an SVG a screen reader would skip

```bash
optikit svg check ./src/icons                  # ✓ per file, exit 2 if any fails
optikit svg check ./public/art --require-name  # files placed as is must carry a name
```

- Fails what is wrong in the file however it is used: an `aria-labelledby` or `aria-describedby` that points to an id the file does not have, a name (`<title>`, `aria-label`) without `role="img"`, which some screen readers skip, and `role="img"` without a name, unless the SVG is hidden with `aria-hidden="true"` (as Font Awesome writes its icons).
- An SVG with no name of its own passes by default and is counted in a summary line: an icon set is usually named (`aria-label`) or hidden (`aria-hidden="true"`) where each icon is used. `--require-name` fails it, for SVGs that land on the page as they are.
- An SVG with `aria-hidden="true"`, `role="presentation"` or `role="none"` is decorative and passes.
- Exits **1** when nothing was found or a file could not be read, like `video check`. Writes nothing.

## `favicon`: full favicon set from one image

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

## `font`: a font file → woff2, cut to the characters you use

```bash
optikit font ./fonts/brand --out public/fonts                          # every glyph, as woff2
optikit font ./fonts/brand --subset latin,cyrillic --out public/fonts  # only those characters
optikit font Brand.ttf --subset latin --pin ROND=100,opsz=14           # two axes fixed at one value
```

- For the font file a client or a designer sends (TTF, OTF, WOFF). A font from Google Fonts or Fontsource already comes as woff2 cut by script: leave it.
- Measured on Inter (variable, 875 KB TTF): 339 KB as woff2 with every glyph, 123 KB with `--subset latin,cyrillic`. Manrope: 167 KB → 52 KB → 33 KB.
- Subsets: `latin`, `latin-ext`, `cyrillic`, `cyrillic-ext`, `greek`, after the ones Google Fonts serves. Several go into one file. A variable font keeps its axes; its OpenType features (`calt`, `case`, stylistic sets) are kept.
- **Axes of a variable font.** Every axis the file can move along costs weight, used or not. When two or more are left and the result is over 100 KB, the output says what each one costs, the heaviest first (with more than six, it only lists them). `--pin ROND=100,opsz=14` fixes an axis at one value and leaves the others variable. Measured on a brand font with three axes, `--subset latin`: 427 KB with all of them, 72 KB with two fixed. It is never done by default, because it changes how the letters look: fix an axis only when the design keeps it at one value. A value outside the axis, or an axis the font lacks, fails that font and names what it has. With `wght` fixed, `fonts.css` gets that one weight.
- Writes `fonts.css` next to the fonts: one `@font-face` per file, with the family, weight (a range for a variable font) and style read from the font itself, `font-display: swap`, and the `unicode-range` of the subset. A later run into the same `--out` keeps the rules already there and replaces only those of the fonts it writes again, so fonts can arrive one at a time. A `fonts.css` that optikit did not write is left alone: the run stops before converting anything.
- The font's copyright and licence text (`name` 0, 13, 14) are kept: the subsetter drops them by default.
- ⚠ when the font marks itself as not embeddable (OS/2 `fsType`). optikit cannot read a licence; it says what the file says, and the font is still written.
- Engine: HarfBuzz (`subset-font`, WebAssembly), no native build.

## `trim`: crop transparent padding

```bash
optikit trim ./icons --out ./public/icons
optikit trim logo.png --threshold 50
```

- Trims transparent/empty padding from **PNG & WebP** (sharp `.trim()`), handy for Figma exports with extra whitespace around an icon.
- Default threshold **120** (aggressive, clears alpha "ghosts"); tune with `--threshold <0–255>`. Flags: `--out`, `--threshold`.

## `placeholder`: inline placeholders for images you already have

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

## Icon finishing

Not about file size, about geometry. These commands fix what the browser gets right by the ruler and the eye still reads as wrong.

### `icon audit`: optical centring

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

## `check`: one pass over the folder your site serves

```bash
optikit check public                 # ✖ per defect, exit 2 if any
optikit check dist --skip dims       # leave a kind out
optikit check public --json          # one JSON object: { checked, defects: [{ file, kind, message }], unread: [{ file, message }], next: [string] }
```

Report only: it writes nothing. Four kinds, each a defect a visitor meets, not a matter of taste:

| Kind | What fails |
| --- | --- |
| `faststart` | an mp4, m4v or mov whose index sits after the media, so the first play waits for the whole file |
| `svg` | an `aria` reference to an id the file lacks, a name without `role="img"`, `role="img"` without a name (as `svg check`) |
| `name` | a file or folder name with a space, `#`, `?`, `%` or a letter outside ASCII: the link breaks or 404s |
| `dims` | an `<img>` or `<video>` in built HTML without `width` and `height`. Unless CSS sizes its box, the page jumps when it loads; when it does, `--skip dims` |

- `node_modules` and dot folders are skipped. Point it at what the site serves (`public/`, `dist/`), not at the project root.
- Exits **1** when nothing was found or a file could not be read, like `video check`; the files it could read are still reported.
- The last lines say what to do next for each kind found, with the command where there is one. File names in it are quoted for a POSIX shell.
- `--json` prints the report on stdout and nothing else there; the exit code is the same. It is what a CI step, a hook or a coding agent reads.

## Exit codes

| Code | Meaning | Whose it is |
| --- | --- | --- |
| `0` | done, or checked and clean | |
| `2` | `check`, `svg check` or `video check` read every file and found defects | the files: fix what is listed |
| `1` | could not do it: a wrong flag, nothing found, a file that could not be read or processed | the setup, or the file named in the output |

A run where some files have defects and one could not be read ends with `1`: a partial look is not a verdict. Any script that stops on a non-zero code works as it did before 0.13.0, when defects also ended with `1`.

## Presets (video resolution ceilings)

| Preset | Long side at most | Wide clip | Vertical clip |
| --- | --- | --- | --- |
| `mobile` | 1280 px | 1280×720 | 720×1280 |
| `desktop` (and the default of `compress`) | 1920 px | 1920×1080 | 1080×1920 |

The ceiling is on the longer side, so a vertical phone clip is capped as a wide one is. The other side follows the aspect ratio, both sides come out even (H.264 needs it), and nothing is upscaled. `--max-width` caps the width instead, when you want a width.

## Output behaviour

Every command reads a file, a folder or a glob, writes to `--out`, and checks what it wrote before it reports it.

- **Sources are never modified.** Output goes to `--out` (default `optimized/`), mirroring the input's structure, ready to drop into your project.
- **No write goes through a symbolic link.** A link at an output, at a folder on the way to it, or in a relative `--out` stops the run, so a cloned repository cannot aim `optimized/` elsewhere. When the link is your project's own (Laravel's `public/storage`), pass `--out` as an absolute path: that is used as it resolves. An output that is the source itself (`--out` set to the input folder) is refused too.
- **keep-smaller:** for same-format re-encodes (SVG, `@2x` originals), if the optimized file isn't smaller than the source, the original is kept, so optimizing never makes a file worse.
- **Phone photos stay upright.** The EXIF rotation tag is applied before encoding, because encoders drop it without turning the pixels.
- **One bad file does not stop the batch.** It is named, the rest still run, and the command exits 1 at the end.
- **Safe to re-run.** A directory run skips the `--out` folder when it sits inside the input, so a second `optikit img .` does not process the first run's files.

### `--web-names`: safe file names, any language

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

## What it doesn't do

- It does not replace the framework's image component. Images that go through `next/image` or Astro's `<Image>` already get WebP, AVIF and `srcset`.
- It writes files; the markup is yours. `img --widths` prints the `srcset`, and `sizes` is yours to add, because it depends on the page's CSS.
- No JPEG XL: it would need an external encoder, and wins only for old JPEGs without an original.
- Video needs ffmpeg on the machine; images, SVG, favicons and `video check` do not.

## Inside

TypeScript (`strict` + `noUncheckedIndexedAccess`), ESM, Node 24. Four engines (**sharp**, **ffmpeg** via `spawn`, **svgo**, **png-to-ico**) sit behind a single `Tool<Job>` contract (Strategy), resolved by a small Factory and driven by a uniform Command layer. Argv is validated at the boundary with **Zod**; pure logic (naming, bitrate, presets) is covered by **Vitest**.

See [docs/architecture.md](architecture.md) for the full design: layers, type contracts and data flow.

## Quality and engineering

- **TypeScript strict:** `strict` + `noUncheckedIndexedAccess`, ESM, no `any` in the codebase.
- **Validated at the boundary:** every command's argv goes through a **Zod** schema before any work starts, so bad input fails fast with a readable message instead of deep inside sharp/ffmpeg.
- **Tested where it matters:** Vitest on the logic: output naming (`@1x`/`@2x` rules), input paths (parentheses, brackets, Cyrillic, the output folder), EXIF rotation, 2-pass bitrate math, human size parsing (`3mb`), preset resolution, MP4 atom walking (incl. 64-bit sizes), centre-of-mass maths (a triangle balances at 1/3 of its height), poster frame scoring and timecodes, web names (incl. both encodings of one letter and name collisions), and the argv schemas. Sharp runs for real where pixels are the result: favicon corners, placeholders, phone photos, optical centring. ffmpeg stays out of the tests, because CI doesn't have it.
- **CI on every push and PR:** `lint → test → build` on Node 24, plus the input-path tests on Windows (GitHub Actions).
- **Publish gate:** `prepublishOnly` re-runs lint + tests + build, so a broken build can't reach npm.
- **Safe by design:** sources are never modified; **keep-smaller** means an "optimized" file is discarded if it isn't actually smaller than the original.
