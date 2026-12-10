// Proof that pdf-lib with fontkit embeds the bundled Courier Prime and produces a one-page PDF.
import { PDFDocument } from 'pdf-lib';
import fontkit from '@pdf-lib/fontkit';

export async function makeFontProofPdf(fontBytes: Uint8Array): Promise<{ bytes: Uint8Array; fontName: string }> {
  const pdf = await PDFDocument.create();
  pdf.registerFontkit(fontkit);
  const font = await pdf.embedFont(fontBytes, { subset: true });
  const page = pdf.addPage([612, 792]);
  page.drawText('INT. DINER - NIGHT', { x: 108, y: 720, size: 12, font });
  return { bytes: await pdf.save(), fontName: font.name };
}
