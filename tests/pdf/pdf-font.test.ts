import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { expect, test } from 'vitest';
import { makeFontProofPdf } from '../../src/selftest/pdfProof';
import { PDFDocument } from 'pdf-lib';

test('S0 proof: pdf-lib with fontkit embeds the bundled Courier Prime and produces a one-page PDF (Node)', async () => {
  const font = readFileSync(resolve(__dirname, '../../node_modules/@fontsource/courier-prime/files/courier-prime-latin-400-normal.woff'));
  const { bytes, fontName } = await makeFontProofPdf(new Uint8Array(font));
  const pdf = await PDFDocument.load(bytes);
  expect(pdf.getPageCount()).toBe(1);
  expect(fontName).toMatch(/CourierPrime/);
});
