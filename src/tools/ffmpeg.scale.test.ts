import { describe, expect, it } from 'vitest';
import { scaleFilter } from './ffmpeg.tool.js';

describe('scaleFilter', () => {
  it('caps the width and keeps the sides even', () => {
    expect(scaleFilter({ side: 'width', px: 1280 })).toBe('scale=trunc(min(iw\\,1280)/2)*2:-2');
  });

  // A vertical 2160×4096 clip came out 1920×3640 when only the width was capped.
  it('caps the long side: the width of a wide frame, the height of a tall one', () => {
    expect(scaleFilter({ side: 'long', px: 1920 })).toBe(
      'scale=if(gte(iw\\,ih)\\,trunc(min(iw\\,1920)/2)*2\\,-2):if(gte(iw\\,ih)\\,-2\\,trunc(min(ih\\,1920)/2)*2)',
    );
  });

  it('has no filter without a ceiling', () => {
    expect(scaleFilter(undefined)).toBeUndefined();
  });
});
