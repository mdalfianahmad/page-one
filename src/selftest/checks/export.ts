import { PDFDocument } from 'pdf-lib';
import type { CheckDef } from '../../app/types';
import { read } from '../../core/fountain';
import { layout } from '../../core/layout';
import { isEncodingError } from '../../core/model';
import { bundledPdfFonts, exportPdfText } from '../../features/export';
import lateShiftText from '../../../fixtures/late-shift.fountain?raw';

/** US-080-AC5: late-shift.fountain exports to PDF in this engine, and the bytes parse as a PDF with the expected page count. */
const exportCheck: CheckDef = {
  name: 'export',
  async run() {
    const doc = read(new TextEncoder().encode(lateShiftText));
    if (isEncodingError(doc)) throw new Error(`late-shift: ${doc.message}`);
    const script = layout(doc, { paper: 'letter' }).pages.length;
    const text = await exportPdfText(doc, { paper: 'letter', fonts: await bundledPdfFonts() });
    const bytes = new TextEncoder().encode(text); // as the atomic write command stores it
    const pages = (await PDFDocument.load(bytes)).getPageCount();
    if (pages !== script + 1) throw new Error(`late-shift: expected ${script + 1} pages, got ${pages}`);
    return `late-shift parsed as PDF: ${pages} pages (title page + ${script})`;
  },
};

export default exportCheck;
