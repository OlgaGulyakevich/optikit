import { describe, it, expect } from 'vitest';
import { imgSchema } from './img.schema.js';

describe('imgSchema', () => {
  it('fills defaults when only input is given', () => {
    expect(imgSchema.parse({ input: 'assets' })).toEqual({
      input: 'assets',
      out: 'optimized',
      quality: 85,
      avif: false,
      fast: false,
      retina: false,
      webNames: false, // off by default: existing output names must not change
    });
  });

  it('coerces a string quality to a number', () => {
    expect(imgSchema.parse({ input: 'a', quality: '80' }).quality).toBe(80);
  });

  it('rejects quality out of range', () => {
    expect(() => imgSchema.parse({ input: 'a', quality: 0 })).toThrow();
    expect(() => imgSchema.parse({ input: 'a', quality: 101 })).toThrow();
  });

  it('accepts --fast with --avif and points at the flag without it', () => {
    expect(imgSchema.parse({ input: 'a', avif: true, fast: true }).fast).toBe(true);
    expect(imgSchema.safeParse({ input: 'a', fast: true }).error?.issues[0]?.path).toEqual(['fast']);
  });

  it('accepts several inputs, as a shell passes an expanded glob', () => {
    expect(imgSchema.parse({ input: ['a.png', 'b.png'] }).input).toEqual(['a.png', 'b.png']);
    expect(() => imgSchema.parse({ input: [] })).toThrow();
  });

  it('rejects missing input', () => {
    expect(() => imgSchema.parse({})).toThrow();
  });
});
