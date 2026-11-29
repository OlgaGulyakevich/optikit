import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, it, expect } from 'vitest';
import { SvgParseError, SvgoTool, hasExecutableContent, optimizeSvg } from './svgo.tool.js';

describe('SvgParseError', () => {
  it('names the file svgo itself never mentions', () => {
    const error = new SvgParseError('icons/logo.svg', new Error('<input>:1:54: Unexpected close tag'));

    expect(error.file).toBe('icons/logo.svg');
    expect(error.message).toBe('icons/logo.svg: 1:54: Unexpected close tag');
  });

  it('keeps a message that has no <input> prefix as-is', () => {
    const error = new SvgParseError('a.svg', new Error('something else went wrong'));

    expect(error.message).toBe('a.svg: something else went wrong');
  });

  it('survives a non-Error being thrown', () => {
    const error = new SvgParseError('a.svg', 'plain string');

    expect(error.message).toBe('a.svg: plain string');
  });

  it('keeps the original error reachable as cause', () => {
    const cause = new Error('<input>:1:1: Non-whitespace before first tag.');
    const error = new SvgParseError('a.svg', cause);

    expect(error.cause).toBe(cause);
    expect(error).toBeInstanceOf(Error);
  });
});

describe('hasExecutableContent', () => {
  it.each([
    ['<script> element', '<svg><script>alert(1)</script></svg>'],
    ['self-closing script', '<svg><script src="x.js"/></svg>'],
    ['event handler', '<svg><rect onload="go()"/></svg>'],
    ['handler with spaces', '<svg><rect onclick = "go()"/></svg>'],
    ['javascript: link', '<svg><a href="javascript:go()"><rect/></a></svg>'],
    ['uppercase', '<svg><SCRIPT>alert(1)</SCRIPT></svg>'],
    // What a text pattern cannot see but svgo removes (security scan 29.11.2026, F1/F3).
    ['a prefixed script', '<svg xmlns="http://www.w3.org/2000/svg" xmlns:s="http://www.w3.org/2000/svg"><s:script>alert(1)</s:script></svg>'],
    ['srcdoc in foreignObject', '<svg xmlns="http://www.w3.org/2000/svg"><foreignObject><iframe xmlns="http://www.w3.org/1999/xhtml" srcdoc="&lt;script&gt;alert(1)&lt;/script&gt;"/></foreignObject></svg>'],
    ['javascript: as a character reference', '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink"><a xlink:href="&#106;avascript:alert(1)"><rect/></a></svg>'],
    ['javascript: split by a tab', '<svg xmlns="http://www.w3.org/2000/svg"><a href="java&#9;script:alert(1)"><rect/></a></svg>'],
  ])('flags %s', (_label, svg) => {
    expect(hasExecutableContent(svg)).toBe(true);
  });

  it.each([
    ['a plain icon', '<svg xmlns="http://www.w3.org/2000/svg"><rect width="10" height="10"/></svg>'],
    ['a normal href', '<svg><a href="/about"><rect/></a></svg>'],
    // "on" inside a word must not trip the handler pattern.
    ['a word starting with on', '<svg><title>Onion</title><rect/></svg>'],
  ])('leaves %s alone', (_label, svg) => {
    expect(hasExecutableContent(svg)).toBe(false);
  });
});

// The scan's file: the script hides from a text check, and the quotes make svgo's output
// larger than the source, so keep-smaller would copy the original back.
describe('SvgoTool forbids putting the original back', () => {
  it('when svgo removed a script that the text does not show', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'optikit-svgo-'));
    const input = join(dir, 'logo.svg');
    await writeFile(
      input,
      `<svg xmlns="http://www.w3.org/2000/svg" xmlns:s="http://www.w3.org/2000/svg" viewBox="0 0 9 9"><s:script>alert(1)</s:script><text y="9">${'"'.repeat(30)}</text></svg>`,
    );

    const result = await new SvgoTool().run({ input, output: join(dir, 'out.svg') });
    await rm(dir, { recursive: true, force: true });

    expect(result.preserveOutput).toBe(true);
  });
});

// An optimised SVG still has to say what it is to a screen reader (OLG-235).
describe('optimizeSvg keeps the accessible name and role', () => {
  const ns = 'xmlns="http://www.w3.org/2000/svg"';
  const idsIn = (svg: string) => [...svg.matchAll(/\sid="([^"]+)"/g)].map((match) => match[1]);

  it('keeps role="img" on the root', () => {
    const out = optimizeSvg(`<svg ${ns} viewBox="0 0 24 24" role="img"><path d="M8 5v14l11-7z"/></svg>`, true);

    expect(out).toContain('role="img"');
  });

  it('keeps the id that aria-labelledby points to', () => {
    const out = optimizeSvg(
      `<svg ${ns} viewBox="0 0 24 24" role="img" aria-labelledby="play-title"><title id="play-title">Play</title><path d="M8 5v14l11-7z"/></svg>`,
      true,
    );

    expect(out).toContain('aria-labelledby="play-title"');
    expect(idsIn(out)).toContain('play-title');
  });

  it('keeps every id a space-separated aria-describedby lists', () => {
    const out = optimizeSvg(
      `<svg ${ns} viewBox="0 0 24 24" aria-describedby="d1 d2"><desc id="d1">First</desc><desc id="d2">Second</desc><path d="M0 0h1v1z"/></svg>`,
      true,
    );

    expect(idsIn(out)).toEqual(expect.arrayContaining(['d1', 'd2']));
  });

  it('keeps a role on an element inside the drawing', () => {
    const out = optimizeSvg(`<svg ${ns}><path role="presentation" d="M0 0h1v1z"/></svg>`, true);

    expect(out).toContain('role="presentation"');
  });

  // The fix must not switch id clean-up off altogether.
  it('still removes an id nothing refers to', () => {
    const out = optimizeSvg(`<svg ${ns}><path id="layer-1" d="M0 0h1v1z"/></svg>`, true);

    expect(idsIn(out)).toEqual([]);
  });
});
