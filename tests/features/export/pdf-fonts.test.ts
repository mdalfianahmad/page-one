import { PDFDict, PDFDocument, PDFName, PDFStream } from 'pdf-lib';
import { expect, test } from 'vitest';
import { action, doc, heading } from '../../../src/core/model';
import { PDF_GEOMETRY, renderPdf } from '../../../src/features/export';
import { linesOf, nodeFonts, readPdf } from './support';

test('US-080-AC4: Courier Prime is embedded, text is selectable, and bold, italic, and underline appear', async () => {
  const d = doc(
    heading('INT. DINER - NIGHT'),
    action([
      { text: 'Plain ' },
      { text: 'bold', bold: true },
      { text: ' ' },
      { text: 'slanted', italic: true },
      { text: ' ' },
      { text: 'both', bold: true, italic: true },
      { text: ' ' },
      { text: 'under', underline: true },
    ]),
  );
  const bytes = await renderPdf(d, { paper: 'letter', fonts: nodeFonts() });
  const pdf = await readPdf(bytes);
  const page = pdf.pages[0]!;

  // Embedded: every font is a Courier Prime subset with its font file in the PDF.
  const loaded = await PDFDocument.load(bytes);
  const files = loaded.context.enumerateIndirectObjects().filter(([, o]) => o instanceof PDFDict && o.has(PDFName.of('FontFile2')) || o instanceof PDFDict && o.has(PDFName.of('FontFile3')));
  expect(files.length).toBe(4);
  for (const [, o] of files) expect((o as PDFDict).lookup(PDFName.of('FontFile2')) ?? (o as PDFDict).lookup(PDFName.of('FontFile3'))).toBeInstanceOf(PDFStream);
  expect(pdf.fontNames.length).toBe(4);
  for (const n of pdf.fontNames) expect(n).toMatch(/^CourierPrime-(Regular|Bold|Italic|BoldItalic)-\d+$/);

  // Selectable: the text reads back through each font's ToUnicode map.
  expect(linesOf(page).map((l) => l.text)).toEqual(['INT. DINER - NIGHT', 'Plain bold slanted both under']);

  // Styles: each run uses the matching face.
  const fontOf = (t: string) => page.runs.find((r) => r.text === t)!.font;
  expect(fontOf('Plain ')).toMatch(/CourierPrime-Regular-\d+$/);
  expect(fontOf('bold')).toMatch(/CourierPrime-Bold-\d+$/);
  expect(fontOf('slanted')).toMatch(/CourierPrime-Italic-\d+$/);
  expect(fontOf('both')).toMatch(/CourierPrime-BoldItalic-\d+$/);

  // Underline: one line under "under", as wide as the word, just below its baseline.
  const under = page.runs.find((r) => r.text === 'under')!;
  expect(page.segments).toHaveLength(1);
  const s = page.segments[0]!;
  expect(s.y1).toBe(s.y2);
  expect(under.y - s.y1).toBeGreaterThan(0);
  expect(under.y - s.y1).toBeLessThan(4);
  expect(s.x1).toBeCloseTo(under.x, 3);
  expect(s.x2 - s.x1).toBeCloseTo(5 * PDF_GEOMETRY.charWidth, 3);
});
