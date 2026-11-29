/** subset-font ships no types. Only the options optikit passes are declared. */
declare module 'subset-font' {
  type Format = 'sfnt' | 'truetype' | 'woff' | 'woff2';
  interface SubsetOptions {
    targetFormat?: Format;
    /** Extra `name` table ids to keep: harfbuzz drops most of them by default. */
    preserveNameIds?: number[];
    /** Keep every glyph; `text` must then be empty. */
    keepAllGlyphs?: boolean;
  }
  function subsetFont(font: Buffer, text: string | null | undefined, options?: SubsetOptions): Promise<Buffer>;
  export default subsetFont;
}
