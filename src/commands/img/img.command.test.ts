import { mkdir, mkdtemp, readdir, rm, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import sharp from 'sharp';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { logger } from '../../core/logger.js';
import { imgCommand } from './img.command.js';

describe('img sizes', () => {
  let dir: string;
  let out: string;

  beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), 'optikit-img-'));
    out = join(dir, 'out');
    await mkdir(join(dir, 'in'));
    vi.spyOn(logger, 'success').mockImplementation(() => undefined);
  });

  afterEach(async () => {
    vi.restoreAllMocks();
    await rm(dir, { recursive: true, force: true });
  });

  const photo = async (name: string, width: number, height: number, orientation?: number) => {
    const image = sharp({ create: { width, height, channels: 3, background: '#3366cc' } });
    await (orientation === undefined ? image : image.withMetadata({ orientation })).toFile(join(dir, 'in', name));
  };
  const sizeOf = async (name: string) => {
    const { width, height } = await sharp(join(out, name)).metadata();
    return [width, height];
  };
  const run = (options: Record<string, unknown>) => imgCommand.run({ input: join(dir, 'in'), out, ...options });

  it('--max brings the long side down and leaves a smaller photo as it is', async () => {
    vi.spyOn(logger, 'info').mockImplementation(() => undefined);
    await photo('camera.jpg', 1200, 675);
    await photo('phone.jpg', 300, 400);

    await run({ max: '600' });

    expect(await sizeOf('camera.webp')).toEqual([600, 338]);
    expect(await sizeOf('phone.webp')).toEqual([300, 400]);
  });

  // Stored on its side: 1200×600 with "turn 90°" is a 600×1200 photo to a person.
  it('--max measures a phone photo the way it is seen', async () => {
    vi.spyOn(logger, 'info').mockImplementation(() => undefined);
    await photo('turned.jpg', 1200, 600, 6);

    await run({ max: '600' });

    expect(await sizeOf('turned.webp')).toEqual([300, 600]);
  });

  it('--max is the size of @2x under --retina', async () => {
    vi.spyOn(logger, 'info').mockImplementation(() => undefined);
    await photo('hero.png', 1200, 800);

    await run({ max: '600', retina: true });

    expect(await sizeOf('hero@2x.png')).toEqual([600, 400]);
    expect(await sizeOf('hero@1x.webp')).toEqual([300, 200]);
  });

  // A flat PNG is so light that the capped copy can weigh more than the original. The original
  // must not come back: the person asked for the size.
  it('--max never swaps a resized file for the lighter original', async () => {
    vi.spyOn(logger, 'info').mockImplementation(() => undefined);
    const width = 64;
    const noise = Buffer.from(Array.from({ length: width * width * 3 }, (_, i) => (i % 6 < 3 ? 0 : 255)));
    await sharp(noise, { raw: { width, height: width, channels: 3 } })
      .png({ compressionLevel: 9, palette: true })
      .toFile(join(dir, 'in', 'grid.png'));

    await run({ max: '61', retina: true });

    expect(await sizeOf('grid@2x.png')).toEqual([61, 61]);
    const [source, capped] = await Promise.all([stat(join(dir, 'in', 'grid.png')), stat(join(out, 'grid@2x.png'))]);
    expect(capped.size).toBeGreaterThan(source.size); // otherwise this test proves nothing
  });

  it('--widths writes a file per width and prints a srcset for each format, AVIF first', async () => {
    const info = vi.spyOn(logger, 'info').mockImplementation(() => undefined);
    await photo('lake view.jpg', 900, 600);

    await run({ widths: '300,600,1200', avif: true });

    expect((await readdir(out)).sort()).toEqual([
      'lake view-300.avif', 'lake view-300.webp',
      'lake view-600.avif', 'lake view-600.webp',
      'lake view-900.avif', 'lake view-900.webp',
    ]);
    expect(await sizeOf('lake view-600.webp')).toEqual([600, 400]);
    expect(info.mock.calls.slice(0, 2).map(([line]) => line)).toEqual([
      '  avif srcset="lake%20view-300.avif 300w, lake%20view-600.avif 600w, lake%20view-900.avif 900w"',
      '  webp srcset="lake%20view-300.webp 300w, lake%20view-600.webp 600w, lake%20view-900.webp 900w"',
    ]);
  });

  it('--widths prints the names that --web-names gave', async () => {
    const info = vi.spyOn(logger, 'info').mockImplementation(() => undefined);
    await photo('Озеро 1.jpg', 400, 300);

    await run({ widths: '200', webNames: true });

    expect(info.mock.calls[0]?.[0]).toBe('  webp srcset="ozero-1-200.webp 200w"');
  });

  // Without the density in the name both would be lake-200.webp, and one photo would vanish.
  it('--widths takes hero@2x.png and leaves hero.png, its smaller copy', async () => {
    const info = vi.spyOn(logger, 'info').mockImplementation(() => undefined);
    await photo('hero.png', 400, 300);
    await photo('hero@2x.png', 800, 600);

    await run({ widths: '200,800' });

    expect((await readdir(out)).sort()).toEqual(['hero-200.webp', 'hero-800.webp']);
    expect(info.mock.calls.flat().join('\n')).toMatch(/hero\.png: skipped, .*hero@2x\.png is the larger copy/);
  });

  it('--widths stops before any write when two photos would get one name', async () => {
    vi.spyOn(logger, 'info').mockImplementation(() => undefined);
    await photo('lake.png', 400, 300);
    await photo('lake.jpg', 400, 300);

    await expect(run({ widths: '200' })).rejects.toThrow(/lake\.jpg.*lake\.png|lake\.png.*lake\.jpg/s);
    await expect(readdir(out)).rejects.toThrow();
  });

  it('--widths sees two names become one under --web-names', async () => {
    vi.spyOn(logger, 'info').mockImplementation(() => undefined);
    await photo('Фото.png', 400, 300);
    await photo('foto@2x.png', 800, 600);

    await expect(run({ widths: '200', webNames: true })).rejects.toThrow('the same names');
  });

  // lake.jpg can be another picture, and larger: only the extension makes hero.png and hero@2x.png a pair.
  it('--widths does not take a @2x of another format for the larger copy', async () => {
    vi.spyOn(logger, 'info').mockImplementation(() => undefined);
    await photo('lake.jpg', 800, 600);
    await photo('lake@2x.png', 400, 300);

    await expect(run({ widths: '200' })).rejects.toThrow('the same names');
  });

  it('names a broken photo once and still writes the others', async () => {
    vi.spyOn(logger, 'info').mockImplementation(() => undefined);
    const error = vi.spyOn(logger, 'error').mockImplementation(() => undefined);
    await writeFile(join(dir, 'in', 'broken.jpg'), 'not a photo');
    await photo('fine.jpg', 400, 300);

    await expect(run({ widths: '100,200' })).rejects.toThrow('1 of 2 file(s) failed');

    expect(error).toHaveBeenCalledTimes(1);
    expect((await readdir(out)).sort()).toEqual(['fine-100.webp', 'fine-200.webp']);
  });
});
