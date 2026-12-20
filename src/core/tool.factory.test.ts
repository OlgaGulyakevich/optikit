import { describe, expectTypeOf, it } from 'vitest';
import type { FfmpegJob } from '../tools/ffmpeg.tool.js';
import type { FontJob } from '../tools/font.tool.js';
import type { IcoJob } from '../tools/ico.tool.js';
import type { SharpJob } from '../tools/sharp.tool.js';
import type { SvgoJob } from '../tools/svgo.tool.js';
import type { Tool } from './tool.js';
import { createTool } from './tool.factory.js';

// Checked by `tsc --noEmit`, not by the run: the factory once returned Tool<unknown>,
// and a job with a misspelt field compiled.
describe('createTool', () => {
  it('returns the tool typed by the job of its engine', () => {
    expectTypeOf(createTool('sharp')).toEqualTypeOf<Tool<SharpJob>>();
    expectTypeOf(createTool('ffmpeg')).toEqualTypeOf<Tool<FfmpegJob>>();
    expectTypeOf(createTool('svgo')).toEqualTypeOf<Tool<SvgoJob>>();
    expectTypeOf(createTool('ico')).toEqualTypeOf<Tool<IcoJob>>();
    expectTypeOf(createTool('harfbuzz')).toEqualTypeOf<Tool<FontJob>>();
  });
});
