import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { expect, test } from 'vitest';
import { layout } from '../../../src/core/layout';
import { PDF_GEOMETRY, renderPdf } from '../../../src/features/export';
import { fixtureDoc, linesOf, nodeFonts, readPdf } from './support';

const golden = (name: string) =>
  JSON.parse(readFileSync(resolve(__dirname, `../../golden/fixtures/${name}.json`), 'utf8')) as { pageCount: number; firstLines?: string[] };

for (const name of ['late-shift', 'feature-120']) {
  test(`US-080-AC2: ${name}.fountain: the PDF has the editor's page count and first line on every page`, async () => {
    const doc = fixtureDoc(`${name}.fountain`);
    // The fixture's title page is cleared so every PDF page is a script page (US-080-AC3 covers the title page).
    doc.titlePage = [];
    const pages = layout(doc, { paper: 'letter' }).pages;
    const expected = golden(name);
    const pdf = await readPdf(await renderPdf(doc, { paper: 'letter', fonts: nodeFonts() }));

    expect(pdf.pages.length).toBe(pages.length);
    expect(pdf.pages.length).toBe(expected.pageCount);
    const top = pdf.pages[0]!.height - PDF_GEOMETRY.topMargin;
    pdf.pages.forEach((p, i) => {
      const first = linesOf(p).find((l) => l.y <= top)!;
      const want = pages[i]!.lines.find((l) => l.kind !== 'blank')!;
      expect(first.text.trimEnd()).toBe(want.text);
      if (expected.firstLines) expect(first.text.trimEnd()).toBe(expected.firstLines[i]);
      expect(first.x).toBeCloseTo(want.col * PDF_GEOMETRY.charWidth, 3);
    });
  }, 30_000);
}
