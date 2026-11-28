import { describe, it, expect } from 'vitest';
import { resolveVideoConfig } from './resolve-preset.js';

describe('resolveVideoConfig', () => {
  it('a preset caps the long side, so a vertical clip gets the same "720p" as a wide one', () => {
    expect(resolveVideoConfig({ preset: 'mobile', mute: false }, { crf: 23 })).toEqual({
      crf: 23,
      ceiling: { side: 'long', px: 1280 },
      mute: false,
    });
  });

  it('uses the provided default CRF when --crf is omitted', () => {
    expect(resolveVideoConfig({ mute: false }, { crf: 28 }).crf).toBe(28);
  });

  it('an explicit --max-width caps the width, whatever the preset and defaults say', () => {
    expect(
      resolveVideoConfig({ preset: 'desktop', crf: 40, maxWidth: 1000, mute: true }, { crf: 28, maxSide: 1920 }),
    ).toEqual({ crf: 40, ceiling: { side: 'width', px: 1000 }, mute: true });
  });

  it('falls back to the default ceiling on the long side', () => {
    expect(resolveVideoConfig({ mute: false }, { crf: 28, maxSide: 1920 }).ceiling).toEqual({ side: 'long', px: 1920 });
  });

  it('no preset and no default ceiling → no resolution limit', () => {
    expect(resolveVideoConfig({ mute: false }, { crf: 23 }).ceiling).toBeUndefined();
  });
});
