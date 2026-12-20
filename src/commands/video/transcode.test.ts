import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { logger } from '../../core/logger.js';
import { collectVideos, splitAv1Copies } from './transcode.js';

let dir: string;

beforeAll(async () => {
  dir = await mkdtemp(join(tmpdir(), 'optikit-videos-'));
  await Promise.all(['clip.mov', 'loop.gif', 'LOOP2.GIF', 'notes.txt', 'photo.png'].map((name) => writeFile(join(dir, name), '')));
});

afterAll(async () => {
  await rm(dir, { recursive: true, force: true });
});

describe('collectVideos', () => {
  // An animated GIF belongs in a <video>: as mp4 it is many times lighter and can be paused.
  it('takes animated GIFs as video input, in any case', async () => {
    const found = (await collectVideos(dir)).map((path) => path.split('/').pop());
    expect(found).toEqual(['LOOP2.GIF', 'clip.mov', 'loop.gif']);
  });

  // A second run over a published folder would encode the copy and overwrite its sibling's result.
  it('leaves out the AV1 copy of a clip in the same folder, not one named on its own', async () => {
    const info = vi.spyOn(logger, 'info').mockImplementation(() => undefined);
    const folder = await mkdtemp(join(tmpdir(), 'optikit-av1-'));
    await Promise.all(['hero.mp4', 'hero.av1.mp4', 'lone.av1.mp4'].map((name) => writeFile(join(folder, name), '')));
    const names = async (input: string) => (await collectVideos(input)).map((path) => path.split('/').pop());

    expect(await names(folder)).toEqual(['hero.mp4', 'lone.av1.mp4']);
    expect(info).toHaveBeenCalledWith(expect.stringContaining('hero.av1.mp4: skipped'));
    const both = [join(folder, 'hero.mp4'), join(folder, 'hero.av1.mp4')];
    expect(await collectVideos(both)).toHaveLength(2);
    expect(splitAv1Copies(both)).toEqual({ clips: [both[0]], copies: [both[1]] });
    vi.restoreAllMocks();
    await rm(folder, { recursive: true, force: true });
  });
});
