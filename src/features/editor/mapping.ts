// Lossless mapping between the document model and the editor document.
// A line the writer has not edited carries the original block object (`attrs.block`) and maps back
// to that same object, `src` included. Editing a line drops it (see integrity.ts), so the line maps
// back to a fresh block without `src`. Empty elements are never written to the model.
import type { Mark, Node as PMNode } from 'prosemirror-model';
import { newId, type Block, type Doc, type ElementBlock, type Span } from '../../core/model';
import { schema, type ElementAttrs } from './schema';

function spanNodes(spans: Span[]): PMNode[] {
  return spans
    .filter((s) => s.text.length > 0)
    .map((s) => {
      const marks: Mark[] = [];
      if (s.bold) marks.push(schema.marks.bold.create());
      if (s.italic) marks.push(schema.marks.italic.create());
      if (s.underline) marks.push(schema.marks.underline.create());
      return schema.text(s.text, marks);
    });
}

export function elementNode(block: ElementBlock, keep = true): PMNode {
  const attrs: ElementAttrs = {
    type: block.type,
    id: block.id,
    block: keep ? block : null,
    summary: block.summary ?? null,
    storyline: block.storyline ?? null,
    fixed: block.fixed === true,
  };
  return schema.nodes.element.create(attrs, spanNodes(block.spans));
}

function blockNode(block: Block): PMNode {
  return block.kind === 'element' ? elementNode(block) : schema.nodes.opaque.create({ block });
}

/** A new script starts with one empty Scene Heading. */
export function emptyEditorDoc(): PMNode {
  return schema.nodes.doc.create(null, [schema.nodes.element.create({ type: 'scene_heading', id: newId() })]);
}

export function toEditorDoc(model: Doc): PMNode {
  const nodes = model.blocks.map(blockNode);
  return nodes.length ? schema.nodes.doc.create(null, nodes) : emptyEditorDoc();
}

export function spansOf(node: PMNode): Span[] {
  const spans: Span[] = [];
  node.forEach((child) => {
    const has = (name: string) => child.marks.some((m) => m.type.name === name);
    const span: Span = { text: child.text ?? '' };
    if (has('bold')) span.bold = true;
    if (has('italic')) span.italic = true;
    if (has('underline')) span.underline = true;
    const last = spans[spans.length - 1];
    if (last && !!last.bold === !!span.bold && !!last.italic === !!span.italic && !!last.underline === !!span.underline) last.text += span.text;
    else spans.push(span);
  });
  return spans;
}

function nodeBlock(node: PMNode): Block | null {
  if (node.type === schema.nodes.opaque) return node.attrs.block as Block;
  const a = node.attrs as ElementAttrs;
  if (a.block) return a.block;
  if (node.textContent.length === 0) return null; // an empty element is never written
  const block: ElementBlock = { kind: 'element', id: a.id ?? newId(), type: a.type, spans: spansOf(node) };
  if (a.type === 'scene_heading') {
    if (a.summary != null) block.summary = a.summary;
    if (a.storyline != null) block.storyline = a.storyline;
    if (a.fixed) block.fixed = true;
  }
  return block;
}

/** The editor's blocks folded back into `base` (title page, paper, scratchpad, eol, diagnostics kept as they are). */
export function toModel(editorDoc: PMNode, base: Doc): Doc {
  const blocks: Block[] = [];
  editorDoc.forEach((node) => {
    const b = nodeBlock(node);
    if (b) blocks.push(b);
  });
  return { ...base, blocks };
}
