// Fountain reader and writer (PRD: Fountain file format; CONTRACTS.md §2).
import { newId } from '../model';
import type { Doc, EncodingError } from '../model';
import { decodeUtf8 } from './decode';
import { detectEol, parse } from './reader';
import { serialise } from './writer';

/** Read Fountain text or UTF-8 bytes. Never throws; invalid UTF-8 gives an EncodingError. */
export function read(input: string | Uint8Array): Doc | EncodingError {
  let text = '';
  try {
    const decoded = typeof input === 'string' ? input : decodeUtf8(input);
    if (typeof decoded !== 'string') return decoded;
    text = decoded;
    return parse(text);
  } catch {
    // Last resort: keep every byte as one unsupported block rather than fail.
    const reason = 'could not be read';
    return {
      titlePage: [],
      blocks: text ? [{ kind: 'raw', id: newId(), text, reason, src: { text } }] : [],
      paper: null,
      scratchpad: '',
      eol: detectEol(text),
      diagnostics: text ? [{ line: 1, reason }] : [],
    };
  }
}

/** Write a document as Fountain. Unedited blocks are written byte-for-byte from their source. */
export function write(doc: Doc): string {
  return serialise(doc);
}
