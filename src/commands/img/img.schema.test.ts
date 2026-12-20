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

  const firstIssue = (options: Record<string, unknown>) => imgSchema.safeParse({ input: 'a', ...options }).error?.issues[0];

  it('reads --max as pixels and says so when it looks like a file size', () => {
    expect(imgSchema.parse({ input: 'a', max: '2400' }).max).toBe(2400);
    expect(firstIssue({ max: '2mb' })?.message).toMatch(/pixels, such as 2400/);
    expect(firstIssue({ max: '0' })?.path).toEqual(['max']);
  });

  it('reads --widths as a list', () => {
    expect(imgSchema.parse({ input: 'a', widths: '800,1600, 2400' }).widths).toEqual([800, 1600, 2400]);
  });

  it.each(['800,,1600', '800;1600', '', '800,-5', '800.5'])('refuses --widths "%s" instead of guessing', (widths) => {
    expect(firstIssue({ widths })?.message).toMatch(/such as 800,1600,2400/);
    expect(firstIssue({ widths })?.path[0]).toBe('widths');
  });

  it('refuses two flags that both set the size', () => {
    expect(firstIssue({ widths: '800', max: '2400' })?.path).toEqual(['max']);
    expect(firstIssue({ widths: '800', retina: true })?.path).toEqual(['retina']);
  });

  it('lets --max go with --retina: the cap is the size of @2x', () => {
    expect(imgSchema.parse({ input: 'a', max: '2400', retina: true })).toMatchObject({ max: 2400, retina: true });
  });

  it('rejects missing input', () => {
    expect(() => imgSchema.parse({})).toThrow();
  });
});
