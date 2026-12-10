import type { CheckDef } from '../../app/types';
import { COURIER_PRIME_FILES, loadBundledFont } from '../../assets/fonts';
import { makeFontProofPdf } from '../pdfProof';
import { PDFDocument } from 'pdf-lib';

/** pdf-lib with fontkit embeds every bundled Courier Prime style and produces a one-page PDF in this engine. */
const pdfCourierPrime: CheckDef = {
  name: 'pdf-courier-prime',
  async run() {
    for (const [style, url] of Object.entries(COURIER_PRIME_FILES)) {
      const { bytes, fontName } = await makeFontProofPdf(await loadBundledFont(url));
      if (!/CourierPrime/.test(fontName)) throw new Error(`${style}: embedded font is ${fontName}`);
      const pages = (await PDFDocument.load(bytes)).getPageCount();
      if (pages !== 1) throw new Error(`${style}: expected 1 page, got ${pages}`);
    }
    return `4 styles embedded, 1 page each`;
  },
};

export default pdfCourierPrime;
