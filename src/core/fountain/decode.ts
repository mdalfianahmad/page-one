// Strict UTF-8 decoding with the offset of the first invalid byte.
import type { EncodingError } from '../model';

/** Byte offset of the first invalid UTF-8 sequence, or -1 when the bytes are valid. */
export function firstInvalidUtf8(bytes: Uint8Array): number {
  let i = 0;
  const n = bytes.length;
  while (i < n) {
    const b = bytes[i]!;
    if (b < 0x80) {
      i += 1;
      continue;
    }
    let need: number;
    let min: number;
    if (b >= 0xc2 && b <= 0xdf) {
      need = 1;
      min = 0x80;
    } else if (b >= 0xe0 && b <= 0xef) {
      need = 2;
      min = 0x800;
    } else if (b >= 0xf0 && b <= 0xf4) {
      need = 3;
      min = 0x10000;
    } else {
      return i;
    }
    let cp = b & (0x3f >> need);
    for (let k = 1; k <= need; k++) {
      const c = bytes[i + k];
      if (c === undefined || (c & 0xc0) !== 0x80) return i;
      cp = (cp << 6) | (c & 0x3f);
    }
    if (cp < min || cp > 0x10ffff || (cp >= 0xd800 && cp <= 0xdfff)) return i;
    i += need + 1;
  }
  return -1;
}

/** Decode bytes as strict UTF-8, keeping a leading byte order mark in the text. */
export function decodeUtf8(bytes: Uint8Array): string | EncodingError {
  const offset = firstInvalidUtf8(bytes);
  if (offset !== -1) {
    return { kind: 'encoding_error', offset, message: `The file is not valid UTF-8 (byte ${offset}).` };
  }
  return new TextDecoder('utf-8', { ignoreBOM: true }).decode(bytes);
}
