import { describe, expect, it } from 'vitest';
import { readFontInfo } from './sfnt.js';

/** One SFNT table: a four-letter tag and its bytes. */
type Table = { tag: string; data: Uint8Array };

/** A minimal SFNT file: the table directory, then each table, in the order given. */
const sfnt = (tables: Table[]): Uint8Array => {
  const headerSize = 12 + tables.length * 16;
  const total = tables.reduce((sum, t) => sum + t.data.length, headerSize);
  const out = new Uint8Array(total);
  const view = new DataView(out.buffer);
  view.setUint32(0, 0x00010000);
  view.setUint16(4, tables.length);
  let offset = headerSize;
  tables.forEach((table, i) => {
    const record = 12 + i * 16;
    [...table.tag].forEach((ch, j) => view.setUint8(record + j, ch.charCodeAt(0)));
    view.setUint32(record + 8, offset);
    view.setUint32(record + 12, table.data.length);
    out.set(table.data, offset);
    offset += table.data.length;
  });
  return out;
};

/** OS/2 with the three fields optikit reads: weight, fsType, fsSelection. */
const os2 = ({ weight, fsType, italic }: { weight: number; fsType: number; italic: boolean }): Table => {
  const data = new Uint8Array(78);
  const view = new DataView(data.buffer);
  view.setUint16(4, weight);
  view.setUint16(8, fsType);
  view.setUint16(62, italic ? 1 : 0);
  return { tag: 'OS/2', data };
};

/** A `name` table with Windows (UTF-16BE) records. */
const name = (records: { id: number; text: string }[]): Table => {
  const strings = records.map((r) => {
    const bytes = new Uint8Array(r.text.length * 2);
    [...r.text].forEach((ch, i) => new DataView(bytes.buffer).setUint16(i * 2, ch.charCodeAt(0)));
    return bytes;
  });
  const stringOffset = 6 + records.length * 12;
  const data = new Uint8Array(stringOffset + strings.reduce((sum, s) => sum + s.length, 0));
  const view = new DataView(data.buffer);
  view.setUint16(2, records.length);
  view.setUint16(4, stringOffset);
  let at = 0;
  records.forEach((r, i) => {
    const rec = 6 + i * 12;
    view.setUint16(rec, 3);
    view.setUint16(rec + 2, 1);
    view.setUint16(rec + 4, 0x409);
    view.setUint16(rec + 6, r.id);
    view.setUint16(rec + 8, strings[i]?.length ?? 0);
    view.setUint16(rec + 10, at);
    data.set(strings[i] ?? new Uint8Array(), stringOffset + at);
    at += strings[i]?.length ?? 0;
  });
  return { tag: 'name', data };
};

type Axis = { tag: string; min: number; def: number; max: number };

/** An `fvar` table. Fixed 16.16 values; `count` and `recordSize` can lie about the content. */
const fvar = (axes: Axis | Axis[], { count, recordSize = 20 }: { count?: number; recordSize?: number } = {}): Table => {
  const list = [axes].flat();
  const data = new Uint8Array(16 + list.length * 20);
  const view = new DataView(data.buffer);
  view.setUint16(0, 1);
  view.setUint16(4, 16);
  view.setUint16(8, count ?? list.length);
  view.setUint16(10, recordSize);
  list.forEach((axis, i) => {
    const at = 16 + i * 20;
    [...axis.tag].forEach((ch, j) => view.setUint8(at + j, ch.charCodeAt(0)));
    view.setInt32(at + 4, axis.min * 65536);
    view.setInt32(at + 8, axis.def * 65536);
    view.setInt32(at + 12, axis.max * 65536);
  });
  return { tag: 'fvar', data };
};

describe('readFontInfo', () => {
  it('reads the family, the weight and the style of a static font', () => {
    const font = sfnt([os2({ weight: 700, fsType: 0, italic: true }), name([{ id: 1, text: 'Brand Sans' }])]);
    expect(readFontInfo(font)).toEqual({ family: 'Brand Sans', weight: 700, italic: true, embedding: 'allowed', axes: [] });
  });

  it('prefers the typographic family (name 16) over the legacy one (name 1)', () => {
    const font = sfnt([
      os2({ weight: 400, fsType: 0, italic: false }),
      name([
        { id: 1, text: 'Brand Sans Light' },
        { id: 16, text: 'Brand Sans' },
      ]),
    ]);
    expect(readFontInfo(font).family).toBe('Brand Sans');
  });

  it('gives a variable font its weight range from the wght axis', () => {
    const font = sfnt([
      os2({ weight: 400, fsType: 0, italic: false }),
      name([{ id: 1, text: 'Flex' }]),
      fvar({ tag: 'wght', min: 100, def: 400, max: 900 }),
    ]);
    expect(readFontInfo(font).weight).toEqual([100, 900]);
    expect(readFontInfo(font).axes).toEqual([{ tag: 'wght', min: 100, default: 400, max: 900 }]);
  });

  // The table comes from whoever made the file, and each axis can cost a pass of the subsetter.
  describe('an fvar table that lies', () => {
    const axis = (tag: string) => ({ tag, min: 0, def: 50, max: 100 });
    const axesOf = (table: Table) => readFontInfo(sfnt([name([{ id: 1, text: 'Odd' }]), table])).axes.map(({ tag }) => tag);

    it('does not read one axis again and again when the record size is zero', () => {
      expect(axesOf(fvar(axis('wght'), { count: 65535, recordSize: 0 }))).toEqual([]);
    });

    it('lists a repeated axis once', () => {
      expect(axesOf(fvar([axis('ROND'), axis('ROND'), axis('opsz')]))).toEqual(['ROND', 'opsz']);
    });

    it('leaves out a tag with a control character, which would reach the terminal', () => {
      expect(axesOf(fvar([axis('\u001b[2J'), axis('wght')]))).toEqual(['wght']);
    });

    it('stops at 64 axes', () => {
      const many = Array.from({ length: 300 }, (_, i) => axis(`A${String(i).padStart(3, '0')}`));
      expect(axesOf(fvar(many))).toHaveLength(64);
    });
  });

  // fsType bit 1: "Restricted License embedding", the font may not be embedded at all.
  it('flags a font whose fsType restricts embedding', () => {
    const font = sfnt([os2({ weight: 400, fsType: 0x0002, italic: false }), name([{ id: 1, text: 'Shop' }])]);
    expect(readFontInfo(font).embedding).toBe('restricted');
  });

  it('allows a font with preview-and-print or editable embedding', () => {
    for (const fsType of [0x0004, 0x0008]) {
      const font = sfnt([os2({ weight: 400, fsType, italic: false }), name([{ id: 1, text: 'Shop' }])]);
      expect(readFontInfo(font).embedding).toBe('allowed');
    }
  });

  // The name comes from a stranger's file: a newline would end the CSS string in fonts.css,
  // and an escape sequence would reach the terminal.
  it('strips control characters from the family name, falling back to "font" when nothing is left', () => {
    const evil = sfnt([os2({ weight: 400, fsType: 0, italic: false }), name([{ id: 1, text: 'Brand\n}body{\u001b[31m' }])]);
    expect(readFontInfo(evil).family).toBe('Brand}body{[31m');
    const empty = sfnt([os2({ weight: 400, fsType: 0, italic: false }), name([{ id: 1, text: '\u0007\u001b' }])]);
    expect(readFontInfo(empty).family).toBe('font');
  });

  it('falls back to "font" and 400 when the tables are missing', () => {
    expect(readFontInfo(sfnt([]))).toEqual({ family: 'font', weight: 400, italic: false, embedding: 'allowed', axes: [] });
  });

  it('throws on a file that is not SFNT, naming what it is', () => {
    const woff2 = new Uint8Array([0x77, 0x4f, 0x46, 0x32, 0, 0, 0, 0, 0, 0, 0, 0]);
    expect(() => readFontInfo(woff2)).toThrow('not an SFNT');
  });
});
