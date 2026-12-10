// Bundled font files (SIL OFL), resolved to local URLs by the build. Nothing is fetched from a font host.
import courierPrimeRegular from '@fontsource/courier-prime/files/courier-prime-latin-400-normal.woff?url';
import courierPrimeItalic from '@fontsource/courier-prime/files/courier-prime-latin-400-italic.woff?url';
import courierPrimeBold from '@fontsource/courier-prime/files/courier-prime-latin-700-normal.woff?url';
import courierPrimeBoldItalic from '@fontsource/courier-prime/files/courier-prime-latin-700-italic.woff?url';

export const COURIER_PRIME_FILES = {
  regular: courierPrimeRegular,
  italic: courierPrimeItalic,
  bold: courierPrimeBold,
  boldItalic: courierPrimeBoldItalic,
} as const;

/** Loads a bundled font file from the app's own origin. */
export async function loadBundledFont(url: string): Promise<Uint8Array> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Font not bundled: ${url} (${res.status})`);
  return new Uint8Array(await res.arrayBuffer());
}
