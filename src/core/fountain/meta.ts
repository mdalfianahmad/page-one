// What the reader remembers about the bytes it read, outside the document model:
// the title page and closing comment block bytes, and which block followed each block.
import type { Doc, Paper, Source, TitleField } from '../model';

export interface DocMeta {
  /** Byte order mark, title page, and blank lines before the first block, exactly as read. */
  head: string;
  bom: string;
  titlePage: TitleField[];
  /** The closing `/* page-one` block exactly as read, or null. */
  trailer: { text: string; paper: Paper | null; scratchpad: string } | null;
}

const docMeta = new WeakMap<object, DocMeta>();
const nextOf = new WeakMap<Source, string | null>();

export function rememberDoc(doc: Doc, meta: DocMeta): void {
  docMeta.set(doc, meta);
  docMeta.set(doc.titlePage, meta);
}

/** Found through the document object, or through its title page array when the document was shallow-copied. */
export function recallDoc(doc: Doc): DocMeta | undefined {
  return docMeta.get(doc) ?? docMeta.get(doc.titlePage);
}

export function rememberNext(src: Source, nextId: string | null): void {
  nextOf.set(src, nextId);
}

/** The id of the block that followed this source when it was read; undefined when unknown. */
export function recallNext(src: Source): string | null | undefined {
  return nextOf.has(src) ? nextOf.get(src) : undefined;
}
