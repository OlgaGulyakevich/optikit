import { mkdir, mkdtemp, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import sharp from 'sharp';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { logger } from '../../core/logger.js';
import { ogCommand } from './og.command.js';

const svg = (body: string, box = '0 0 1200 630') => `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="${box}">${body}</svg>`;
const PLATE = '<rect width="1200" height="630" fill="#ff0000"/>';

describe('og', () => {
  let dir: string;
  let out: string;
  let warnings: string[];

  beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), 'optikit-og-'));
    out = join(dir, 'out');
    warnings = [];
    for (const method of ['info', 'success'] as const) vi.spyOn(logger, method).mockImplementation(() => undefined);
    vi.spyOn(logger, 'warn').mockImplementation((line) => void warnings.push(line));
  });

  afterEach(async () => {
    vi.restoreAllMocks();
    await rm(dir, { recursive: true, force: true });
  });

  const run = async (name: string, content: string | Buffer, options: Record<string, unknown> = {}) => {
    await writeFile(join(dir, name), content);
    await ogCommand.run({ input: join(dir, name), out, ...options });
  };
  const look = async (name: string) => {
    const { data, info } = await sharp(join(out, name)).removeAlpha().raw().toBuffer({ resolveWithObject: true });
    const at = (x: number, y: number) => [...data.subarray((y * info.width + x) * 3, (y * info.width + x) * 3 + 3)];
    return { size: [info.width, info.height], at };
  };

  it('crops a photo to 1200×630 JPEG, as before', async () => {
    const photo = await sharp({ create: { width: 2000, height: 2000, channels: 3, background: '#3366cc' } }).png().toBuffer();
    await run('photo.png', photo);
    expect(await readdir(out)).toEqual(['photo-og.jpg']);
    expect((await look('photo-og.jpg')).size).toEqual([1200, 630]);
  });

  it('draws an SVG cover as PNG, where flat colour stays flat', async () => {
    await run('cover.svg', svg(PLATE));
    const { size, at } = await look('cover-og.png');
    expect(size).toEqual([1200, 630]);
    expect(at(600, 300)).toEqual([255, 0, 0]);
    expect(warnings).toEqual([]);
  });

  // An SVG has no pixels of its own: a small viewBox must be drawn at the target size, not enlarged.
  it('draws a small viewBox sharp', async () => {
    await run('small.svg', svg('<rect width="60" height="63" fill="#000"/><rect x="60" width="60" height="63" fill="#fff"/>', '0 0 120 63'));
    const { at } = await look('small-og.png');
    expect([at(598, 300), at(601, 300)]).toEqual([[0, 0, 0], [255, 255, 255]]);
  });

  it('puts a cover without a plate on white: a network would show the transparency as black', async () => {
    await run('bare.svg', svg('<circle cx="600" cy="315" r="50"/>'));
    expect((await look('bare-og.png')).at(5, 5)).toEqual([255, 255, 255]);
  });

  // `og ./pages` ran before SVG covers existed: the icons in the folder must not turn into previews.
  it('takes an SVG only when it is named', async () => {
    const photo = await sharp({ create: { width: 1300, height: 700, channels: 3, background: '#3366cc' } }).png().toBuffer();
    await writeFile(join(dir, 'photo.png'), photo);
    await writeFile(join(dir, 'icon.svg'), svg(PLATE));

    await ogCommand.run({ input: dir, out });
    expect(await readdir(out)).toEqual(['photo-og.jpg']);
    await ogCommand.run({ input: `${dir}/*.svg`, out });
    expect((await readdir(out)).sort()).toEqual(['icon-og.png', 'photo-og.jpg']);
  });

  it('does not turn the icons of a folder into previews because a cover was named beside it', async () => {
    await mkdir(join(dir, 'photos'));
    await writeFile(join(dir, 'photos', 'icon.svg'), svg(PLATE));
    await writeFile(join(dir, 'cover.svg'), svg(PLATE));
    await ogCommand.run({ input: [join(dir, 'cover.svg'), join(dir, 'photos')], out });
    expect(await readdir(out)).toEqual(['cover-og.png']);
  });

  it('takes an SVG named through a pattern with braces', async () => {
    await writeFile(join(dir, 'cover.svg'), svg(PLATE));
    await ogCommand.run({ input: `${dir}/*.{svg,png}`, out });
    expect(await readdir(out)).toEqual(['cover-og.png']);
  });

  it('leaves the icons of a folder called svg-icons alone', async () => {
    await mkdir(join(dir, 'svg-icons'));
    await writeFile(join(dir, 'svg-icons', 'icon.svg'), svg(PLATE));
    await ogCommand.run({ input: `${dir}/svg-icons/*`, out });
    await expect(readdir(out)).rejects.toThrow();
  });

  it('--size gives another size, such as the one GitHub wants', async () => {
    await run('cover.svg', svg('<rect width="1280" height="640" fill="#0f0"/>', '0 0 1280 640'), { size: '1280x640' });
    expect((await look('cover-og.png')).size).toEqual([1280, 640]);
    expect(warnings).toEqual([]);
  });

  it('says when the crop cuts a drawn cover', async () => {
    await run('wide.svg', svg('<rect width="1280" height="640"/>', '0 0 1280 640'));
    expect(warnings.join()).toContain('1280×640 does not fit 1200×630 without a crop');
  });

  // Each of these leaves a hole or another font in the picture, and the file looks written all the same.
  it.each([
    ['live text', '<text x="9" y="99">Hi</text>', 'live text'],
    ['an outside image', '<image href="photo.png" width="9" height="9"/>', 'refers to another file'],
    ['a shape from a sprite', '<use href="sprite.svg#a"/>', 'refers to another file'],
    ['a filter with an outside image', '<filter id="f"><feImage xlink:href="a.png"/></filter>', 'refers to another file'],
    ['a style with an outside file', '<style>.a{fill:url(paint.svg#b)}</style>', 'refers to another file'],
    ['HTML inside', '<foreignObject width="9" height="9"><p xmlns="http://www.w3.org/1999/xhtml">x</p></foreignObject>', '<foreignObject>'],
  ])('warns about %s', async (_label, body, text) => {
    await run('cover.svg', svg(PLATE + body));
    expect(warnings.join()).toContain(text);
  });

  it('does not warn about an image embedded in the file', async () => {
    const dot = (await sharp({ create: { width: 2, height: 2, channels: 3, background: '#00f' } }).png().toBuffer()).toString('base64');
    await run('cover.svg', svg(`${PLATE}<image href="data:image/png;base64,${dot}" width="9" height="9"/>`));
    expect(warnings).toEqual([]);
  });

  it('does not warn about a shape or a paint from the same file', async () => {
    await run('cover.svg', svg(`${PLATE}<defs><g id="a"/></defs><use href="#a"/><style>.b{fill:url(#p)}</style>`));
    expect(warnings).toEqual([]);
  });

  // How a browser writes quotes inside a style attribute.
  it('does not warn about its own gradient behind &quot;', async () => {
    await run('cover.svg', svg(`${PLATE}<rect style="fill: url(&quot;#g&quot;)" width="9" height="9"/>`));
    expect(warnings).toEqual([]);
  });

  it.each(['1280', '1280x', '0x630', '1280x640x2', '99999x10'])('refuses --size %s', async (size) => {
    await expect(ogCommand.run({ input: dir, size })).rejects.toThrow(/1280x640/);
  });
});
