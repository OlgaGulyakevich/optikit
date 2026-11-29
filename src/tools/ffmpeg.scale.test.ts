import { describe, expect, it } from 'vitest';
import { scaleFilter, videoFilter } from './ffmpeg.tool.js';

// A PAL 16:9 clip stores 720×576 with pixels 64:45 wide and plays as 1024×576. Kept as stored,
// its poster came out 5:4 and `--max-width 640` let it play about 910 wide.
describe('videoFilter', () => {
  it('turns pixels square first, even with no ceiling, so the stored size is the size it plays at', () => {
    expect(videoFilter(undefined)).toBe('scale=trunc(iw*sar/2)*2:trunc(ih/2)*2,setsar=1');
  });

  it('applies the ceiling to the square-pixel frame, not to the stored one', () => {
    expect(videoFilter({ side: 'width', px: 640 })).toBe(
      'scale=trunc(iw*sar/2)*2:trunc(ih/2)*2,setsar=1,scale=trunc(min(iw\\,640)/2)*2:-2',
    );
  });
});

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
