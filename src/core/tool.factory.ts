import type { Engine, Tool } from './tool.js';
import { SharpTool, type SharpJob } from '../tools/sharp.tool.js';
import { FfmpegTool, type FfmpegJob } from '../tools/ffmpeg.tool.js';
import { SvgoTool, type SvgoJob } from '../tools/svgo.tool.js';
import { IcoTool, type IcoJob } from '../tools/ico.tool.js';
import { FontTool, type FontJob } from '../tools/font.tool.js';

/** The job each engine takes. */
interface JobOf {
  sharp: SharpJob;
  ffmpeg: FfmpegJob;
  svgo: SvgoJob;
  ico: IcoJob;
  harfbuzz: FontJob;
}

/**
 * Engine → tool registry (Factory). A new engine is one line in `Engine`, one in `JobOf` and one
 * here: the mapped type makes TypeScript ask for the missing ones, and refuse a tool of another job.
 */
const registry: { [E in Engine]: () => Tool<JobOf[E]> } = {
  sharp: () => new SharpTool(),
  ffmpeg: () => new FfmpegTool(),
  svgo: () => new SvgoTool(),
  ico: () => new IcoTool(),
  harfbuzz: () => new FontTool(),
};

/** The tool for `engine`, typed by its job: a misspelt field of the job does not compile. */
export const createTool = <E extends Engine>(engine: E): Tool<JobOf[E]> => registry[engine]();
