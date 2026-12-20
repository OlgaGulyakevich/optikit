import type { FontAxis } from './font-axes.js';

/** What a font says about itself, for the `@font-face` rule and the licence warning. */
export type FontInfo = {
  family: string;
  /** usWeightClass, or the wght axis range of a variable font. */
  weight: number | [number, number];
  italic: boolean;
  /** `restricted`: the OS/2 fsType says the font may not be embedded. */
  embedding: 'allowed' | 'restricted';
  /** The axes of a variable font; none for a static one. */
  axes: FontAxis[];
};

/** SFNT versions: TrueType outlines, the Apple `true` tag, and CFF (`OTTO`). */
const SFNT_VERSIONS = new Set([0x00010000, 0x74727565, 0x4f54544f]);

/** fsType bit 1: Restricted License embedding. Bits 2 and 3 (preview, editable) lift it. */
const RESTRICTED = 0x0002;
const LIFTS_RESTRICTION = 0x0004 | 0x0008;

const tagAt = (view: DataView, at: number): string =>
  String.fromCharCode(view.getUint8(at), view.getUint8(at + 1), view.getUint8(at + 2), view.getUint8(at + 3));

/** Each table's view, by tag. A table that runs past the end of the file is left out. */
const tablesOf = (font: Uint8Array): Map<string, DataView> => {
  const view = new DataView(font.buffer, font.byteOffset, font.byteLength);
  const tables = new Map<string, DataView>();
  const count = view.getUint16(4);
  for (let i = 0; i < count; i += 1) {
    const record = 12 + i * 16;
    if (record + 16 > font.byteLength) break;
    const offset = view.getUint32(record + 8);
    const length = view.getUint32(record + 12);
    if (offset + length > font.byteLength) continue;
    tables.set(tagAt(view, record), new DataView(font.buffer, font.byteOffset + offset, length));
  }
  return tables;
};

/** C0 and C1 control characters, DEL included: never part of a name, and unsafe in CSS and a terminal. */
// eslint-disable-next-line no-control-regex -- matching control characters is the point
const CONTROL = /[\u0000-\u001f\u007f-\u009f]/g;

/** A name record's text: Windows records are UTF-16BE, Mac Roman ones read as Latin-1. */
const nameOf = (table: DataView | undefined, id: number): string | undefined => {
  if (!table || table.byteLength < 6) return undefined;
  const count = table.getUint16(2);
  const strings = table.getUint16(4);
  const found: { platform: number; text: string }[] = [];
  for (let i = 0; i < count; i += 1) {
    const rec = 6 + i * 12;
    if (rec + 12 > table.byteLength || table.getUint16(rec + 6) !== id) continue;
    const platform = table.getUint16(rec);
    const length = table.getUint16(rec + 8);
    const start = strings + table.getUint16(rec + 10);
    if (start + length > table.byteLength) continue;
    let text = '';
    if (platform === 3 || platform === 0) {
      for (let j = 0; j + 1 < length; j += 2) text += String.fromCharCode(table.getUint16(start + j));
    } else {
      for (let j = 0; j < length; j += 1) text += String.fromCharCode(table.getUint8(start + j));
    }
    found.push({ platform, text });
  }
  // A Windows record is the one browsers and design tools show.
  // The text comes from whoever made the file: control characters are dropped before it reaches CSS or a terminal.
  return (found.find((f) => f.platform === 3) ?? found[0])?.text.replace(CONTROL, '').trim() || undefined;
};

/** An axis record is at least this long, and no real font comes near this many axes. */
const AXIS_RECORD = 20;
const MAX_AXES = 64;
const PRINTABLE_TAG = /^[\x20-\x7e]{4}$/;

/**
 * The axes of a variable font, as its `fvar` table lists them. The table comes from whoever made
 * the file: a record size of zero would read one axis thousands of times, and each axis can cost a
 * pass of the subsetter, so sizes, count, tags and repeats are checked here.
 */
const axesOf = (fvar: DataView | undefined): FontAxis[] => {
  if (!fvar || fvar.byteLength < 16) return [];
  const axesOffset = fvar.getUint16(4);
  const axisCount = fvar.getUint16(8);
  const axisSize = fvar.getUint16(10);
  if (axisSize < AXIS_RECORD) return [];
  const axes: FontAxis[] = [];
  for (let i = 0; i < Math.min(axisCount, MAX_AXES); i += 1) {
    const at = axesOffset + i * axisSize;
    if (at + 16 > fvar.byteLength) break;
    const fixed = (offset: number) => fvar.getInt32(at + offset) / 65536; // 16.16 fixed point
    const tag = tagAt(fvar, at);
    if (!PRINTABLE_TAG.test(tag) || axes.some((axis) => axis.tag === tag)) continue;
    axes.push({ tag, min: fixed(4), default: fixed(8), max: fixed(12) });
  }
  return axes;
};

/**
 * Read the family, weight, style and embedding permission from an SFNT font (TrueType or
 * OpenType). WOFF and WOFF2 are compressed: unpack them to SFNT first.
 *
 * @throws when the bytes are not SFNT
 */
export const readFontInfo = (font: Uint8Array): FontInfo => {
  const view = new DataView(font.buffer, font.byteOffset, font.byteLength);
  if (font.byteLength < 12 || !SFNT_VERSIONS.has(view.getUint32(0))) {
    const tag = font.byteLength >= 4 ? tagAt(view, 0) : '';
    throw new Error(`not an SFNT font${tag ? ` (starts with "${tag}")` : ''}`);
  }

  const tables = tablesOf(font);
  const os2 = tables.get('OS/2');
  const name = tables.get('name');
  const axes = axesOf(tables.get('fvar'));
  const wght = axes.find(({ tag }) => tag === 'wght');
  const hasOs2 = os2 !== undefined && os2.byteLength >= 64;

  const fsType = hasOs2 ? os2.getUint16(8) : 0;
  const restricted = (fsType & RESTRICTED) !== 0 && (fsType & LIFTS_RESTRICTION) === 0;

  return {
    family: nameOf(name, 16) ?? nameOf(name, 1) ?? 'font',
    weight: wght ? [Math.round(wght.min), Math.round(wght.max)] : hasOs2 ? os2.getUint16(4) : 400,
    italic: hasOs2 ? (os2.getUint16(62) & 1) === 1 : false,
    embedding: restricted ? 'restricted' : 'allowed',
    axes,
  };
};
