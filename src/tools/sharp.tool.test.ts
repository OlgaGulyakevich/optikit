import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import sharp from 'sharp';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { SharpTool, encodePlaceholder, renderRgba, saveWebp, scaledSize } from './sharp.tool.js';

const frame = (width: number, height: number) =>
  sharp({ create: { width, height, channels: 3, background: '#c8ff00' } }).png().toBuffer();

/** Size of the image inside a data URL. */
const decodedSize = async (dataUrl: string) => {
  const { width, height } = await sharp(Buffer.from(dataUrl.split(',')[1] ?? '', 'base64')).metadata();
  return { width, height };
};

const options = { ceiling: { side: 'long', px: 1920 }, quality: 40 } as const;

describe('encodePlaceholder', () => {
  it('inlines a WebP an eighth of the poster wide', async () => {
    const { placeholder, aspectRatio } = await encodePlaceholder(await frame(1080, 1920), options);
    expect(placeholder.startsWith('data:image/webp;base64,')).toBe(true);
    expect(await decodedSize(placeholder)).toEqual({ width: 135, height: 240 });
    expect(aspectRatio).toBe(0.5625);
  });

  it('counts the eighth from the capped poster, not from a larger source', async () => {
    const { placeholder } = await encodePlaceholder(await frame(3840, 2160), options);
    expect((await decodedSize(placeholder)).width).toBe(240);
  });

  it('lets --placeholder-width choose a size', async () => {
    const { placeholder } = await encodePlaceholder(await frame(1080, 1920), { ...options, width: 32 });
    expect((await decodedSize(placeholder)).width).toBe(32);
  });

  // A vertical frame: the long side is the height, so the poster is 960 wide, and the eighth 120.
  it('counts the eighth from a tall frame capped on its long side', async () => {
    const { placeholder } = await encodePlaceholder(await frame(1080, 2160), options);
    expect((await decodedSize(placeholder)).width).toBe(120);
  });

  it('never enlarges a frame smaller than the requested width', async () => {
    const { placeholder } = await encodePlaceholder(await frame(40, 40), { ...options, width: 64 });
    expect((await decodedSize(placeholder)).width).toBe(40);
  });
});

// A logo from a client can point at the files next to it (security scan 29.11.2026, F7). Opened by
// path, librsvg resolves `href` and `xi:include` against its folder, and drew them into the icons.
describe('an SVG that refers to the files next to it', () => {
  const LOGO =
    '<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64"><rect width="64" height="64" fill="#fff"/><image href="secret.png" width="64" height="64"/></svg>';
  let dir: string;

  beforeAll(async () => {
    dir = await mkdtemp(join(tmpdir(), 'optikit-svgref-'));
    await sharp({ create: { width: 8, height: 8, channels: 3, background: '#ff0000' } }).png().toFile(join(dir, 'secret.png'));
    await writeFile(join(dir, 'logo.svg'), LOGO);
  });

  afterAll(async () => {
    await rm(dir, { recursive: true, force: true });
  });

  it('is drawn without them by the tool', async () => {
    const output = join(dir, 'icon.png');
    await new SharpTool().run({ input: join(dir, 'logo.svg'), output, format: 'png' });

    const { data } = await sharp(output).raw().toBuffer({ resolveWithObject: true });
    expect([...data.subarray(0, 3)]).toEqual([255, 255, 255]);
  });

  it('is drawn without them for the favicon colour check', async () => {
    const rgba = await renderRgba(join(dir, 'logo.svg'), 16);

    expect([...rgba.subarray(0, 3)]).toEqual([255, 255, 255]);
  });
});

describe('SharpTool effort', () => {
  it('reaches the AVIF encoder: another effort gives other bytes', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'optikit-sharp-'));
    try {
      // Noise, so the encoder has decisions to make. Small, and 0 against 5 rather
      // than 9: at the top effort this took 5 s and timed out on a busy machine.
      const noise = Buffer.from(Array.from({ length: 32 * 32 * 3 }, (_, i) => (i * 7919) % 251));
      const input = join(dir, 'noise.png');
      await sharp(noise, { raw: { width: 32, height: 32, channels: 3 } }).png().toFile(input);

      const encode = async (effort: number) => {
        const output = join(dir, `e${effort}.avif`);
        await new SharpTool().run({ input, output, format: 'avif', quality: 50, effort });
        return readFile(output);
      };

      expect((await encode(0)).equals(await encode(5))).toBe(false);
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });
});

describe('a phone photo tagged to be rotated', () => {
  let dir: string;
  let photo: string;

  // Stored 400×200 with the left half red, tagged "rotate 90° clockwise":
  // what a person sees is 200×400 with red on top.
  beforeAll(async () => {
    dir = await mkdtemp(join(tmpdir(), 'optikit-exif-'));
    photo = join(dir, 'phone.jpg');
    const red = await sharp({ create: { width: 200, height: 200, channels: 3, background: '#ff0000' } }).png().toBuffer();
    await sharp({ create: { width: 400, height: 200, channels: 3, background: '#0000ff' } })
      .composite([{ input: red, left: 0, top: 0 }])
      .withMetadata({ orientation: 6 })
      .jpeg({ quality: 95 })
      .toFile(photo);
  });

  afterAll(async () => {
    await rm(dir, { recursive: true, force: true });
  });

  /** Size and whether the top of the image is red, read from a file with no tag left. */
  const look = async (input: string | Buffer) => {
    const { data, info } = await sharp(input).removeAlpha().raw().toBuffer({ resolveWithObject: true });
    const i = Math.floor(info.width / 2) * info.channels + info.width * info.channels * 2;
    return { width: info.width, height: info.height, redOnTop: (data[i] ?? 0) > 150 && (data[i + 2] ?? 0) < 100 };
  };

  it.each(['webp', 'jpeg', 'avif', 'png'] as const)('comes out upright as %s', async (format) => {
    const output = join(dir, `upright.${format}`);
    await new SharpTool().run({ input: photo, output, format, quality: 85 });
    expect(await look(output)).toEqual({ width: 200, height: 400, redOnTop: true });
  });

  it('scales from the width a person sees, for @1x', async () => {
    const output = join(dir, 'half.webp');
    await new SharpTool().run({ input: photo, output, format: 'webp', quality: 85, scale: 0.5 });
    expect(await look(output)).toEqual({ width: 100, height: 200, redOnTop: true });
  });

  it('crops upright, for og and favicon sizes', async () => {
    const output = join(dir, 'crop.jpg');
    await new SharpTool().run({ input: photo, output, format: 'jpeg', quality: 85, resize: { width: 100, height: 100, fit: 'cover' } });
    const { width, height } = await look(output);
    expect({ width, height }).toEqual({ width: 100, height: 100 });
    const portrait = await sharp(output).extract({ left: 0, top: 0, width: 100, height: 2 }).removeAlpha().raw().toBuffer();
    expect((portrait[150] ?? 0) > 150).toBe(true);
  });

  it('renders upright for the plate check', async () => {
    const rgba = await renderRgba(photo, 100);
    expect(Array.from(rgba.subarray((2 * 100 + 50) * 4, (2 * 100 + 50) * 4 + 1))[0]).toBeGreaterThan(150);
  });

  it('gives a placeholder with the ratio and direction a person sees', async () => {
    const { placeholder, aspectRatio } = await encodePlaceholder(await readFile(photo), { ceiling: { side: 'long', px: 1920 }, quality: 40 });
    expect(aspectRatio).toBe(0.5);
    const image = Buffer.from(placeholder.split(',')[1] ?? '', 'base64');
    expect(await look(image)).toEqual({ width: 25, height: 50, redOnTop: true });
  });
});

describe('saveWebp', () => {
  let dir: string;
  beforeAll(async () => {
    dir = await mkdtemp(join(tmpdir(), 'optikit-poster-'));
  });
  afterAll(async () => {
    await rm(dir, { recursive: true, force: true });
  });

  it('caps a tall frame on its height, to match the clip compress writes', async () => {
    const output = join(dir, 'tall.webp');
    expect(await saveWebp(await frame(1080, 2160), output, { ceiling: { side: 'long', px: 1920 }, quality: 80 })).toEqual({ width: 960, height: 1920 });
  });

  it('caps the width when the person asked for a width', async () => {
    const output = join(dir, 'width.webp');
    expect(await saveWebp(await frame(1080, 2160), output, { ceiling: { side: 'width', px: 540 }, quality: 80 })).toEqual({ width: 540, height: 1080 });
  });

  it('never enlarges a small frame', async () => {
    const output = join(dir, 'small.webp');
    expect(await saveWebp(await frame(320, 180), output, { ceiling: { side: 'long', px: 1920 }, quality: 80 })).toEqual({ width: 320, height: 180 });
  });
});

// Expected sizes are what ffmpeg wrote for the same clips, so a poster matches its video.
describe('scaledSize', () => {
  it('gives a tall 4K frame the size ffmpeg gave the clip: 1012×1920', () => {
    expect(scaledSize({ width: 2160, height: 4096 }, { side: 'long', px: 1920 })).toEqual({ width: 1012, height: 1920 });
  });

  it('evens an odd frame below the ceiling, as ffmpeg did: 577×321 → 576×320', () => {
    expect(scaledSize({ width: 577, height: 321 }, { side: 'long', px: 1920 })).toEqual({ width: 576, height: 320 });
  });

  it('caps the width when asked: 2160×4096 at 720 wide → 720×1366', () => {
    expect(scaledSize({ width: 2160, height: 4096 }, { side: 'width', px: 720 })).toEqual({ width: 720, height: 1366 });
  });
});
