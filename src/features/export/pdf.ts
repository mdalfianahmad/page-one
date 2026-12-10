// PDF export (US-080): every page is drawn from the layout engine's pages. Nothing here wraps a line or
// breaks a page; a line is drawn at its `col`, span by span, in the bundled Courier Prime. Black on white
// in every theme (US-064-AC3). The title page (US-080-AC3) is placed line by line from the fields as
// written, without wrapping. Scratchpad, notes, and beats are not in the layout, so not in the PDF.
import fontkit from '@pdf-lib/fontkit';
import {
  PDFArray, PDFDocument, PDFName, PDFNull, PDFRawStream, rgb,
  type PDFFont, type PDFObject, type PDFPage,
} from 'pdf-lib';
import { layout, pageNumberLabel } from '../../core/layout';
import type { Doc, LayoutLine, Paper, Span, TitleField } from '../../core/model';

export interface PdfFonts { regular: Uint8Array; bold: Uint8Array; italic: Uint8Array; boldItalic: Uint8Array }

/** Points. 10 characters per inch, 6 lines per inch; `topMargin` is the first body baseline from the top. */
export const PDF_GEOMETRY = {
  charWidth: 7.2,
  lineHeight: 12,
  fontSize: 12,
  topMargin: 81,
  numberBaseline: 45,
  pageChars: { letter: 85, a4: 82 },
} as const;

const PAGE_SIZE: Record<Paper, [number, number]> = { letter: [612, 792], a4: [595.28, 841.89] };
const BLACK = rgb(0, 0, 0);

type Style = keyof PdfFonts;
const styleOf = (s: Span): Style => (s.bold && s.italic ? 'boldItalic' : s.bold ? 'bold' : s.italic ? 'italic' : 'regular');

const field = (page: readonly TitleField[], key: string): string =>
  page.find((f) => f.key.trim().toLowerCase() === key.toLowerCase())?.value.trim() ?? '';

/** Renders `doc` as PDF bytes. The bytes are plain ASCII (binary streams hex encoded), so they can be written as text. */
export async function renderPdf(doc: Doc, options: { paper: Paper; fonts: PdfFonts }): Promise<Uint8Array> {
  const { paper, fonts } = options;
  const G = PDF_GEOMETRY;
  const pdf = await PDFDocument.create({ updateMetadata: false });
  pdf.registerFontkit(fontkit);
  const embedded = new Map<Style, PDFFont>();
  const font = async (style: Style): Promise<PDFFont> => {
    let f = embedded.get(style);
    if (!f) embedded.set(style, (f = await pdf.embedFont(fonts[style], { subset: true })));
    return f;
  };
  const [width, height] = PAGE_SIZE[paper];
  const baseline = (line: number) => height - G.topMargin - line * G.lineHeight;

  const drawSpans = async (page: PDFPage, col: number, y: number, spans: readonly Span[]) => {
    let x = col * G.charWidth;
    for (const s of spans) {
      if (s.text === '') continue;
      page.drawText(s.text, { x, y, size: G.fontSize, font: await font(styleOf(s)), color: BLACK });
      const w = s.text.length * G.charWidth;
      if (s.underline) page.drawLine({ start: { x, y: y - 2 }, end: { x: x + w, y: y - 2 }, thickness: 0.6, color: BLACK });
      x += w;
    }
  };

  // Title page: only when Title is filled in. It has no number and is not a script page.
  const title = field(doc.titlePage, 'Title');
  if (title !== '') {
    const page = pdf.addPage([width, height]);
    const centred = async (line: number, text: string) => {
      const col = Math.max(0, Math.floor((G.pageChars[paper] - text.length) / 2));
      await drawSpans(page, col, baseline(line), [{ text }]);
    };
    let line = 18;
    for (const key of ['Title', 'Credit', 'Author', 'Source']) {
      const value = key === 'Title' ? title : field(doc.titlePage, key);
      if (value === '') continue;
      for (const part of value.split('\n')) await centred(line++, part.trim());
      line += 1;
    }
    const bottom = [field(doc.titlePage, 'Contact'), field(doc.titlePage, 'Copyright')].filter((v) => v !== '').join('\n').split('\n');
    let at = 46 - bottom.length;
    for (const part of bottom) if (part !== '') await drawSpans(page, 15, baseline(at++), [{ text: part.trim() }]);
  }

  for (const lp of layout(doc, { paper }).pages) {
    const page = pdf.addPage([width, height]);
    const label = pageNumberLabel(lp);
    if (label) await drawSpans(page, label.col, height - G.numberBaseline, [{ text: label.text }]);
    for (const [i, l] of lp.lines.entries()) await drawSpans(page, l.col, baseline(i), spansOf(l));
  }
  return asciiOnly(await pdf.save({ useObjectStreams: false }));
}

const spansOf = (l: LayoutLine): readonly Span[] => (l.spans.length > 0 ? l.spans : l.text === '' ? [] : [{ text: l.text }]);

const HEX = '0123456789ABCDEF';
function hex(bytes: Uint8Array): Uint8Array {
  const out = new Uint8Array(bytes.length * 2 + 1);
  for (let i = 0; i < bytes.length; i++) {
    out[i * 2] = HEX.charCodeAt(bytes[i]! >> 4);
    out[i * 2 + 1] = HEX.charCodeAt(bytes[i]! & 15);
  }
  out[out.length - 1] = 0x3e; // '>' ends ASCIIHex data
  return out;
}

/** Adds an ASCIIHexDecode filter in front of every stream and drops the header's binary marker. */
async function asciiOnly(bytes: Uint8Array): Promise<Uint8Array> {
  const pdf = await PDFDocument.load(bytes, { updateMetadata: false });
  const ctx = pdf.context;
  for (const [ref, obj] of ctx.enumerateIndirectObjects()) {
    if (!(obj instanceof PDFRawStream)) continue;
    const dict = obj.dict;
    const list = (o: PDFObject | undefined): PDFObject[] => (o instanceof PDFArray ? o.asArray() : o ? [o] : []);
    const filters = list(dict.get(PDFName.of('Filter')));
    dict.set(PDFName.of('Filter'), ctx.obj([PDFName.of('ASCIIHexDecode'), ...filters]));
    const parms = dict.get(PDFName.of('DecodeParms'));
    if (parms) dict.set(PDFName.of('DecodeParms'), ctx.obj([PDFNull, ...list(parms)]));
    ctx.assign(ref, PDFRawStream.of(dict, hex(obj.contents)));
  }
  const out = await pdf.save({ useObjectStreams: false });
  for (let i = 0; i < 16 && i < out.length; i++) if (out[i]! > 0x7e) out[i] = 0x25; // '%'
  return out;
}

/**
 * The whole PDF export of `doc` as the text the atomic write command takes: one character per byte. The
 * bytes are ASCII, so the file written as UTF-8 is exactly these bytes.
 */
export async function exportPdfText(doc: Doc, options: { paper: Paper; fonts: PdfFonts }): Promise<string> {
  const bytes = await renderPdf(doc, options);
  let out = '';
  for (let i = 0; i < bytes.length; i += 8192) out += String.fromCharCode(...bytes.subarray(i, i + 8192));
  for (let i = 0; i < out.length; i++) if (out.charCodeAt(i) > 0x7f) throw new Error('PDF bytes are not ASCII');
  return out;
}
