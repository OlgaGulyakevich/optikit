import { describe, it, expect } from 'vitest';
import { dirname, relative } from 'node:path';
import { buildImageJobs, buildOgJobs, buildWidthJobs, commonBaseDir, toPosixPath } from './naming.js';

const opts = { inputBase: 'assets', outDir: 'optimized', quality: 80 };

describe('buildImageJobs', () => {
  it('plain raster → single webp, structure preserved', () => {
    expect(buildImageJobs(['assets/photo.jpg'], opts)).toEqual([
      { input: 'assets/photo.jpg', output: 'optimized/photo.webp', format: 'webp', quality: 80 },
    ]);
  });

  it('mirrors nested sub-folders under the out dir', () => {
    expect(buildImageJobs(['assets/icons/logo.png'], opts)).toEqual([
      { input: 'assets/icons/logo.png', output: 'optimized/icons/logo.webp', format: 'webp', quality: 80 },
    ]);
  });

  it('@2x → 4-variant pack: original @1x/@2x + webp @1x/@2x', () => {
    expect(buildImageJobs(['assets/hero@2x.png'], opts)).toEqual([
      { input: 'assets/hero@2x.png', output: 'optimized/hero@1x.png', format: 'png', quality: 80, scale: 0.5 },
      { input: 'assets/hero@2x.png', output: 'optimized/hero@2x.png', format: 'png', quality: 80 },
      { input: 'assets/hero@2x.png', output: 'optimized/hero@1x.webp', format: 'webp', quality: 80, scale: 0.5 },
      { input: 'assets/hero@2x.png', output: 'optimized/hero@2x.webp', format: 'webp', quality: 80 },
    ]);
  });

  it('@1x without a @2x sibling → webp only', () => {
    expect(buildImageJobs(['assets/logo@1x.png'], opts)).toEqual([
      { input: 'assets/logo@1x.png', output: 'optimized/logo@1x.webp', format: 'webp', quality: 80 },
    ]);
  });

  it('@1x with a @2x sibling → skipped (only the @2x jobs remain)', () => {
    const jobs = buildImageJobs(['assets/logo@1x.png', 'assets/logo@2x.png'], opts);
    expect(jobs).toHaveLength(4);
    expect(jobs.every((job) => job.input === 'assets/logo@2x.png')).toBe(true);
  });

  it('ignores non-raster inputs', () => {
    expect(buildImageJobs(['assets/icon.svg', 'assets/anim.gif'], opts)).toEqual([]);
  });

  it('--avif adds an AVIF variant alongside each WebP', () => {
    expect(buildImageJobs(['assets/photo.jpg'], { ...opts, avif: true })).toEqual([
      { input: 'assets/photo.jpg', output: 'optimized/photo.webp', format: 'webp', quality: 80 },
      { input: 'assets/photo.jpg', output: 'optimized/photo.avif', format: 'avif', quality: 50, effort: 6 },
    ]);
  });

  it('--fast lowers only the AVIF effort; the quality stays the same', () => {
    const avif = buildImageJobs(['assets/photo.jpg'], { ...opts, avif: true, fast: true }).find(
      (job) => job.format === 'avif',
    );
    expect(avif).toMatchObject({ quality: 50, effort: 4 });
  });

  it('--retina treats a plain image as @2x (full 4-variant pack)', () => {
    const outputs = buildImageJobs(['assets/photo.png'], { ...opts, retina: true }).map(
      (job) => job.output,
    );
    expect(outputs).toEqual([
      'optimized/photo@1x.png',
      'optimized/photo@2x.png',
      'optimized/photo@1x.webp',
      'optimized/photo@2x.webp',
    ]);
  });
});

describe('buildWidthJobs', () => {
  const source = { width: 3000, height: 2000 };

  it('plans one file per width, WebP and AVIF, with the height worked out', () => {
    const jobs = buildWidthJobs('assets/trip/lake.jpg', source, [800, 1600], { ...opts, avif: true });

    expect(jobs.map(({ output, resize }) => [output, resize])).toEqual([
      ['optimized/trip/lake-800.webp', { width: 800, height: 533 }],
      ['optimized/trip/lake-800.avif', { width: 800, height: 533 }],
      ['optimized/trip/lake-1600.webp', { width: 1600, height: 1067 }],
      ['optimized/trip/lake-1600.avif', { width: 1600, height: 1067 }],
    ]);
  });

  it('stops at the source width', () => {
    const jobs = buildWidthJobs('assets/lake.jpg', source, [1600, 4000], opts);

    expect(jobs.map(({ output }) => output)).toEqual(['optimized/lake-1600.webp', 'optimized/lake-3000.webp']);
  });

  it('drops the @2x of the source: the width says what the file is', () => {
    expect(buildWidthJobs('assets/hero@2x.png', source, [800], opts)[0]?.output).toBe('optimized/hero-800.webp');
  });
});

describe('toPosixPath', () => {
  it('turns Windows separators into forward slashes', () => {
    expect(toPosixPath('C:\\Users\\Анна\\клипы (1)\\a.mp4', '\\')).toBe('C:/Users/Анна/клипы (1)/a.mp4');
  });

  it('leaves a backslash in a POSIX name alone: there it is a character, not a separator', () => {
    expect(toPosixPath('odd\\name.mp4', '/')).toBe('odd\\name.mp4');
  });
});

describe('commonBaseDir', () => {
  it('returns the shared parent of nested files', () => {
    expect(commonBaseDir(['assets/a.png', 'assets/icons/b.png'])).toBe('assets');
  });

  it('handles a flat directory', () => {
    expect(commonBaseDir(['samples/a.png', 'samples/b.jpg'])).toBe('samples');
  });

  it('returns "." for a single top-level file', () => {
    expect(commonBaseDir(['hero.png'])).toBe('.');
  });

  it('returns "." for an empty list', () => {
    expect(commonBaseDir([])).toBe('.');
  });

  // 29.11.2026: `font ~/Library/Fonts/a.ttf /System/Library/Fonts/b.ttf` gave ".", and the
  // outputs went to ../../../System/… — outside --out.
  it('returns "/" for absolute files that share only the root, so outputs stay under --out', () => {
    expect(commonBaseDir(['/Users/olga/Library/Fonts/a.ttf', '/System/Library/Fonts/b.ttf'])).toBe('/');
  });

  // Code review of 0.12.0, finding 5: `img ../shared/logo.png hero.png` gave ".", and the first
  // output climbed out of --out, where it is now refused.
  it('resolves files that climb out through ".." to different depths', () => {
    const files = ['../shared/logo.png', 'hero.png'];
    const base = commonBaseDir(files);

    expect(files.every((file) => !relative(base, dirname(file)).startsWith('..'))).toBe(true);
  });

  it('resolves a mix of relative and absolute files, instead of escaping --out through ".."', () => {
    const base = commonBaseDir(['assets/a.png', '/tmp/b.png']);
    expect(base).toBe('/');
    expect(relative(base, 'assets').startsWith('..')).toBe(false);
  });
});

describe('buildOgJobs', () => {
  it('makes a 1200×630 cover JPEG named *-og.jpg', () => {
    expect(buildOgJobs(['assets/hero.png'], { inputBase: 'assets', outDir: 'og', quality: 80, size: { width: 1200, height: 630 } })).toEqual([
      {
        input: 'assets/hero.png',
        output: 'og/hero-og.jpg',
        format: 'jpeg',
        quality: 80,
        resize: { width: 1200, height: 630, fit: 'cover' },
      },
    ]);
  });

  it('mirrors structure, draws an SVG as PNG on white, and ignores the rest', () => {
    const jobs = buildOgJobs(['pages/blog/post.jpg', 'pages/cover.svg', 'pages/clip.mp4'], {
      inputBase: 'pages',
      outDir: 'og',
      quality: 80,
      size: { width: 1280, height: 640 },
    });
    expect(jobs.map(({ output, format, background }) => [output, format, background])).toEqual([
      ['og/blog/post-og.jpg', 'jpeg', undefined],
      ['og/cover-og.png', 'png', '#ffffff'],
    ]);
    expect(jobs[1]?.resize).toEqual({ width: 1280, height: 640, fit: 'cover' });
  });
});
