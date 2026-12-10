// The bundled Courier Prime files, loaded from the app's own origin (nothing is fetched from a font host).
import { COURIER_PRIME_FILES, loadBundledFont } from '../../assets/fonts';
import type { PdfFonts } from './pdf';

export async function bundledPdfFonts(): Promise<PdfFonts> {
  const [regular, bold, italic, boldItalic] = await Promise.all(
    [COURIER_PRIME_FILES.regular, COURIER_PRIME_FILES.bold, COURIER_PRIME_FILES.italic, COURIER_PRIME_FILES.boldItalic].map(loadBundledFont),
  );
  return { regular: regular!, bold: bold!, italic: italic!, boldItalic: boldItalic! };
}
