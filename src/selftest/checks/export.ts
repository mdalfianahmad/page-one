import { PDFDocument } from 'pdf-lib';
import type { CheckDef } from '../../app/types';
import { read } from '../../core/fountain';
import { layout } from '../../core/layout';
import { isEncodingError } from '../../core/model';
import { bundledPdfFonts, eolFor, exportPdfText, formatPlainText } from '../../features/export';
import lateShiftText from '../../../fixtures/late-shift.fountain?raw';

/**
 * US-080-AC5: late-shift.fountain exports to PDF in this engine, and the bytes parse as a PDF with the expected page count.
 * US-081-AC3: its text export uses the line endings of the operating system the native side reports.
 */
const exportCheck: CheckDef = {
  name: 'export',
  async run({ platform }) {
    const doc = read(new TextEncoder().encode(lateShiftText));
    if (isEncodingError(doc)) throw new Error(`late-shift: ${doc.message}`);
    const script = layout(doc, { paper: 'letter' }).pages.length;
    const text = await exportPdfText(doc, { paper: 'letter', fonts: await bundledPdfFonts() });
    const bytes = new TextEncoder().encode(text); // as the atomic write command stores it
    const pages = (await PDFDocument.load(bytes)).getPageCount();
    if (pages !== script + 1) throw new Error(`late-shift: expected ${script + 1} pages, got ${pages}`);
    const os = await platform.window.os();
    if (platform.kind === 'tauri' && os !== 'macos' && os !== 'windows') throw new Error(`unexpected platform: ${os}`);
    const txt = formatPlainText(doc, { paper: 'letter', eol: eolFor(os) });
    const crlf = txt.includes('\r\n');
    if (crlf !== (os === 'windows') || txt.replace(/\r\n/g, '').includes(crlf ? '\n' : '\r')) throw new Error(`text export: mixed line endings on ${os}`);
    return `late-shift parsed as PDF: ${pages} pages (title page + ${script}); text: ${os} line endings ${crlf ? 'CRLF' : 'LF'}`;
  },
};

export default exportCheck;
