# optikit architecture

A CLI utility for optimizing web assets (images, video, OG images, favicons, SVG, fonts), checking a folder before it ships, and optically centring icons. Built in TypeScript (`strict`), ESM-only, distributed as an npm package with an `optikit` bin command.

## Overview

The codebase is organized **by layer**, each with a single responsibility:

```text
cli → commands → tools → core / utils
```

- **cli**: the entry point: parses arguments and registers commands.
- **commands**: one task per command (`img`, `og`, `video`, `svg`, `favicon`, `trim`, `placeholder`, `font`, `icon`, `check`, `skill`), including presets and input validation.
- **tools**: the engines that actually do the work (sharp, ffmpeg, svgo, png-to-ico, HarfBuzz through subset-font), hidden behind a single interface.
- **core / utils**: shared contracts, services, and pure helper functions.

Extensibility is the design goal: **a new engine is one new strategy in `src/tools/`**, plus its name, its job type and its line in the factory. Once the name is there, the project does not compile until the other two are. A command that reuses an existing engine is even cheaper: `trim`, for example, just adds a `SharpJob.trim` option plus a command folder; `icon audit` adds `SvgoJob.opticalFix` and reuses sharp to rasterize.

## Folder structure

```text
optikit/
├── src/
│   ├── cli.ts                      # bin entry: shebang + commander, command registration
│   ├── commands/                   # ── Command layer (task + presets)
│   │   ├── img/
│   │   │   ├── img.command.ts      #   flags → validate → build jobs → tool.run → report
│   │   │   └── img.schema.ts       #   Zod schema for config + inferred type
│   │   ├── og/
│   │   ├── video/
│   │   │   ├── video.command.ts    #   parent: registers convert, compress, faststart, check, poster
│   │   │   ├── convert.command.ts
│   │   │   ├── compress.command.ts
│   │   │   ├── faststart.command.ts #  stream-copy remux, index to the front
│   │   │   ├── check.command.ts    #   atom-order gate for CI (exit 2)
│   │   │   ├── poster.command.ts   #   score frames → best / candidates + sheet / --at; placeholders.json
│   │   │   ├── read-atoms.ts       #   file → atom headers (IO adapter)
│   │   │   ├── video.schema.ts     #   Zod (shared base + per-command)
│   │   │   ├── video.presets.ts    #   mobile / desktop ceilings
│   │   │   ├── resolve-preset.ts   #   preset + flags → config
│   │   │   └── transcode.ts        #   shared ffmpeg job runner
│   │   ├── favicon/
│   │   ├── svg/                    #   optimize; check: accessible names (exit 2)
│   │   ├── trim/                   #   trim transparent padding (reuses sharp)
│   │   ├── placeholder/            #   images → placeholders.json; placeholder-file.ts is shared with video poster
│   │   ├── font/                   #   subset by language, pin variable axes, @font-face to paste
│   │   ├── icon/
│   │   │   ├── icon.command.ts     #   parent: registers audit
│   │   │   ├── audit.command.ts    #   measure → verdict → (--fix) svgo translate → re-measure
│   │   │   └── measure.ts          #   SVG file → render on a padded canvas → ink centre + bounds + mark
│   │   ├── check/                  #   every defect in a served folder; --json for scripts and the plugin hook
│   │   └── skill/                  #   agent skills: list, print, --install
│   ├── tools/                      # ── Strategy layer (engines)
│   │   ├── sharp.tool.ts           #   implements Tool<SharpJob>
│   │   ├── ffmpeg.tool.ts          #   implements Tool<FfmpegJob> (spawn + ffprobe inside)
│   │   ├── svgo.tool.ts
│   │   ├── ico.tool.ts             #   png-to-ico
│   │   └── font.tool.ts            #   HarfBuzz (subset-font, WebAssembly)
│   ├── core/                       # ── framework
│   │   ├── tool.ts                 #   contracts: Tool<Job>, ToolResult, Engine
│   │   ├── tool.factory.ts         #   Factory: engine → Tool
│   │   ├── command.ts              #   CliCommand contract
│   │   ├── defects.ts              #   how a gate ends: 2 defects, 1 could not check
│   │   ├── batch.ts                #   one failed file is named, the rest still run, exit 1 at the end
│   │   ├── file.service.ts         #   input discovery (disk first, then glob), keep-smaller
│   │   └── logger.ts               #   output + progress
│   └── utils/                      # ── pure functions = unit-test target
│       ├── avif-quality.ts         #   WebP quality → the AVIF quality that looks the same
│       ├── calc-bitrate.ts         #   size + duration → bitrate
│       ├── naming.ts               #   @1x / @2x suffixes, output paths
│       ├── posix-path.ts           #   forward slashes on every OS
│       ├── next-step.ts            #   the command that fixes each kind of defect, names shell-quoted
│       ├── av1-source.ts           #   the <source> pair for an AV1 file beside H.264
│       ├── svg-drawable.ts         #   what librsvg leaves out of a drawn cover
│       ├── image-size.ts           #   caps, width ladders, srcset
│       ├── font-axes.ts            #   variable font axes: reading --pin, what each axis weighs
│       ├── parse-size.ts           #   "200mb" → bytes
│       ├── mp4-atoms.ts            #   top-level atom walk + faststart verdict
│       ├── optical-center.ts       #   centre of mass, ink bounds, fix plan (translate / grow viewBox), verify, mark
│       ├── frame-score.ts          #   brightness, Laplacian sharpness, picks, timecodes
│       ├── web-name.ts             #   any language → safe web name, collisions
│       ├── format-issues.ts        #   Zod issues → "--flag: message" lines
│       ├── icon-background.ts      #   plate colour for an icon that must be opaque
│       ├── placeholder.ts          #   placeholders.json: entry shape, keys, merge
│       ├── site-check.ts           #   unsafe file names, tags without width and height
│       ├── svg-a11y.ts             #   does an SVG have a name, or say it is decorative
│       ├── unicode-subsets.ts      #   language → unicode-range
│       ├── …                       #   font and file-size helpers
│       └── *.test.ts               #   tests co-located (Vitest)
├── package.json
├── tsconfig.json
└── README.md
```

## Design patterns

| Pattern | Where | How |
| --- | --- | --- |
| **Strategy** | `src/tools/*` | `Tool<Job>`: sharp / ffmpeg / svgo / ico / harfbuzz are interchangeable engines. A new tool is a new file. |
| **Factory** | `core/tool.factory.ts` | Maps `engine → Tool` via a registry that keeps the job type: `createTool('sharp')` is a `Tool<SharpJob>`. |
| **Command** | `src/commands/*` | `CliCommand` + presets = a task with its settings. |
| **Generics** | `Tool<Job>`, `z.infer<typeof schema>` | Type-safe config per tool, derived from the validation schema. |

Most commands drive a single engine; `favicon` composes several through the same Factory: sharp renders the PNG sizes, png-to-ico packs the `.ico`, and (for an SVG source) svgo emits a scalable `favicon.svg`.

## Key contracts

Contracts are the skeleton of the app: commands and tools are built on top of ready-made types, not the other way around.

```ts
// core/tool.ts: Strategy contract
export type Engine = 'sharp' | 'ffmpeg' | 'svgo' | 'ico' | 'harfbuzz';

export interface ToolResult {
  readonly outputs: readonly string[]; // paths of generated files
  readonly notes?: readonly string[]; // what the person should know: engines do not log
  readonly preserveOutput?: boolean; // content changed on purpose: do not swap the original back
}

/** Strategy: an engine runs one job. How it runs (spawn / function call) is a tool-internal detail. */
export interface Tool<Job> {
  run(job: Job): Promise<ToolResult>;
}
```

```ts
// core/command.ts: Command layer (commander.Command ≠ our CliCommand)
import type { Command as Program } from 'commander';

export interface CliCommand {
  readonly name: string; // "img", "compress"
  register(program: Program): void; // attach flags / description
  run(raw: unknown): Promise<void>; // validate (Zod) → jobs → tool.run → report
}
```

```ts
// core/tool.factory.ts: the registry keeps each engine with its job
interface JobOf {
  sharp: SharpJob;
  ffmpeg: FfmpegJob;
  // … one line per engine
}
const registry: { [E in Engine]: () => Tool<JobOf[E]> } = {
  sharp: () => new SharpTool(),
  ffmpeg: () => new FfmpegTool(),
  // …
};
export const createTool = <E extends Engine>(engine: E): Tool<JobOf[E]> => registry[engine]();
```

```ts
// commands/trim/trim.schema.ts: config via Zod (type inferred with z.infer)
export const trimSchema = z.object({
  input: inputSchema, // a file, a folder or a glob
  out: z.string().default('optimized'),
  threshold: z.coerce.number().min(0).default(120),
  webNames: z.boolean().default(false),
});
export type TrimConfig = z.infer<typeof trimSchema>;
```

## Data flow

```text
argv → commander → CliCommand.run(raw)
  → Zod validate ─────────────→ Config (typed)
  → helpers (naming / resolve-preset / calc-bitrate) → Job[]
  → createTool(engine) ───────→ Tool (Strategy)
  → Tool.run(job)  (sequentially per job) → ToolResult
  → logger (per-file result + summary + <link> snippet for favicon)
```

## spawn vs in-process

`ffmpeg` is an external binary, driven via `spawn` and communication over stdout/stderr. `sharp`, `svgo`, `png-to-ico` and `subset-font` are npm libraries called as functions returning a `Promise`. The single `Tool<Job>.run()` interface **hides this difference inside each strategy**: `FfmpegTool` wraps `spawn` + `ffprobe` in a Promise, while `SharpTool` simply `await`s `sharp(...)`. The caller never needs to know how an engine runs, which is the point of the Strategy pattern.

## Testing strategy

Tests target the **pure logic** (no IO): output naming & retina rules, common base directory, bitrate calculation, size parsing, preset resolution, MP4 atom walking, centre-of-mass maths, poster frame scoring, web names, the AVIF quality table, the icon plate rule, placeholder merging, and Zod schema validation. Types that matter are tested too: the factory test fails in `tsc` when an engine loses its job type.

The atom walker takes a `read(offset, length)` callback instead of a path, so tests feed it an in-memory buffer; the command layer passes a real file handle.

A few tests touch the disk or run sharp for real, because the result is the point: `collectInputs` against files named with parentheses and brackets, favicon corners, placeholders, and a triangle rendered through sharp, the only way to prove the SVG → pixels → offset chain. librsvg is in-process and deterministic. ffmpeg stays out, because CI doesn't have it. The engines themselves (sharp, ffmpeg, svgo, png-to-ico, HarfBuzz) are not unit-tested: that responsibility belongs to the upstream libraries.

CI runs everything on Ubuntu, and the input-path tests on Windows as well, since backslash paths can only be proven there.
