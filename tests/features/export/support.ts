// Shared helpers for the export tests: the bundled fonts read from disk (Node), and a reader that takes a
// PDF apart again: each page's text runs (text from the embedded font's ToUnicode map, position, font),
// drawn line segments, and fill colours. Tests compare what is read back with the layout engine's pages.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { decodePDFRawStream, PDFArray, PDFDict, PDFDocument, PDFName, PDFRawStream, PDFRef, PDFStream } from 'pdf-lib';
import { read } from '../../../src/core/fountain';
import { isEncodingError, type Doc } from '../../../src/core/model';
import type { PdfFonts } from '../../../src/features/export';

const fontFile = (name: string) =>
  new Uint8Array(readFileSync(resolve(__dirname, `../../../node_modules/@fontsource/courier-prime/files/courier-prime-latin-${name}.woff`)));

export const nodeFonts = (): PdfFonts => ({
  regular: fontFile('400-normal'),
  italic: fontFile('400-italic'),
  bold: fontFile('700-normal'),
  boldItalic: fontFile('700-italic'),
});

export function fixtureDoc(name: string): Doc {
  const d = read(readFileSync(resolve(__dirname, `../../../fixtures/${name}`), 'utf8'));
  if (isEncodingError(d)) throw new Error(d.message);
  return d;
}

export interface Run { text: string; x: number; y: number; font: string }
export interface Segment { x1: number; y1: number; x2: number; y2: number }
export interface ReadPage { width: number; height: number; runs: Run[]; segments: Segment[]; fills: string[]; rects: number }
export interface ReadPdf { pages: ReadPage[]; fontNames: string[] }

const bytesOf = (s: PDFStream): Uint8Array => (s instanceof PDFRawStream ? decodePDFRawStream(s).decode() : (s as PDFStream & { getContents(): Uint8Array }).getContents());
const latin = (b: Uint8Array) => Array.from(b, (c) => String.fromCharCode(c)).join('');

function toUnicodeMap(stream: PDFStream): Map<number, string> {
  const map = new Map<number, string>();
  const src = latin(bytesOf(stream));
  const hexText = (h: string) => String.fromCodePoint(...(h.match(/.{4}/g) ?? []).map((u) => parseInt(u, 16)));
  for (const block of src.matchAll(/beginbfchar([\s\S]*?)endbfchar/g))
    for (const m of block[1]!.matchAll(/<([0-9a-fA-F]+)>\s*<([0-9a-fA-F]+)>/g)) map.set(parseInt(m[1]!, 16), hexText(m[2]!));
  for (const block of src.matchAll(/beginbfrange([\s\S]*?)endbfrange/g))
    for (const m of block[1]!.matchAll(/<([0-9a-fA-F]+)>\s*<([0-9a-fA-F]+)>\s*<([0-9a-fA-F]+)>/g)) {
      const lo = parseInt(m[1]!, 16), hi = parseInt(m[2]!, 16), start = parseInt(m[3]!, 16);
      for (let g = lo; g <= hi; g++) map.set(g, String.fromCodePoint(start + g - lo));
    }
  return map;
}

/** Reads a PDF back: text runs per page in drawing order, with the font each run uses. */
export async function readPdf(bytes: Uint8Array): Promise<ReadPdf> {
  const pdf = await PDFDocument.load(bytes);
  const ctx = pdf.context;
  const fontNames = new Set<string>();
  const pages: ReadPage[] = [];
  for (const page of pdf.getPages()) {
    const fonts = new Map<string, { name: string; cmap: Map<number, string> }>();
    const fontDict = page.node.Resources()?.lookup(PDFName.of('Font'), PDFDict);
    for (const [key, ref] of fontDict?.entries() ?? []) {
      const f = ctx.lookup(ref, PDFDict);
      const name = f.lookup(PDFName.of('BaseFont'), PDFName).decodeText();
      fontNames.add(name);
      fonts.set(key.decodeText(), { name, cmap: toUnicodeMap(f.lookup(PDFName.of('ToUnicode'), PDFStream)) });
    }
    const contents = page.node.Contents();
    const streams: PDFStream[] = contents instanceof PDFArray
      ? contents.asArray().map((r) => ctx.lookup(r as PDFRef, PDFStream))
      : contents ? [contents as PDFStream] : [];
    const src = streams.map((s) => latin(bytesOf(s))).join('\n');
    const tokens = src.match(/<[0-9a-fA-F\s]*>|\/[^\s/<>[\]()]+|\[|\]|[-+]?\d*\.?\d+|[A-Za-z'"*]+/g) ?? [];
    const runs: Run[] = [], segments: Segment[] = [], fills: string[] = [];
    let rects = 0, font = '', x = 0, y = 0, start: [number, number] = [0, 0];
    const stack: string[] = [];
    for (const t of tokens) {
      const num = (i: number) => Number(stack[stack.length - i]);
      switch (t) {
        case 'Tf': font = stack[stack.length - 2]!.slice(1); break;
        case 'Tm': x = num(2); y = num(1); break;
        case 'Td': x += num(2); y += num(1); break;
        case 'Tj': {
          const hex = stack[stack.length - 1]!.replace(/[<>\s]/g, '');
          const f = fonts.get(font)!;
          runs.push({ text: (hex.match(/.{4}/g) ?? []).map((g) => f.cmap.get(parseInt(g, 16)) ?? '�').join(''), x, y, font: f.name });
          break;
        }
        case 'm': start = [num(2), num(1)]; break;
        case 'l': segments.push({ x1: start[0], y1: start[1], x2: num(2), y2: num(1) }); break;
        case 'rg': fills.push(`${num(3)} ${num(2)} ${num(1)}`); break;
        case 'g': fills.push(`${num(1)} ${num(1)} ${num(1)}`); break;
        case 're': rects += 1; break;
      }
      stack.push(t);
      if (stack.length > 8) stack.shift();
    }
    const { width, height } = page.getSize();
    pages.push({ width, height, runs, segments, fills, rects });
  }
  return { pages, fontNames: [...fontNames] };
}

/** The text lines of a page, top to bottom: runs on the same baseline joined in x order, with each line's x. */
export function linesOf(page: ReadPage): { y: number; x: number; text: string }[] {
  const byY = new Map<number, Run[]>();
  for (const r of page.runs) byY.set(r.y, [...(byY.get(r.y) ?? []), r]);
  return [...byY.entries()]
    .sort((a, b) => b[0] - a[0])
    .map(([y, rs]) => {
      rs.sort((a, b) => a.x - b.x);
      return { y, x: rs[0]!.x, text: rs.map((r) => r.text).join('') };
    });
}
