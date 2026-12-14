// ProseMirror schema for the eight script elements. One `element` node per line (block); its
// `type` attribute is the element type. Blocks the editor does not edit (act, beat, raw) are kept
// whole in an `opaque` atom so the mapping back to the document model is lossless.
import { Schema, type DOMOutputSpec, type Node as PMNode } from 'prosemirror-model';
import { ELEMENT_TYPES, type Block, type ElementBlock, type ElementType } from '../../core/model';

const isElementType = (v: string | null): v is ElementType => !!v && (ELEMENT_TYPES as readonly string[]).includes(v);

export interface ElementAttrs {
  type: ElementType;
  /** Block id; null on a line the editor has just created (a fresh id is assigned in the same transaction). */
  id: string | null;
  /** The block exactly as read, kept while the writer has not edited the line; null once edited. */
  block: ElementBlock | null;
  summary: string | null;
  storyline: string | null;
  /** US-113: only on a Scene Heading. */
  fixed: boolean;
}

export const schema = new Schema({
  nodes: {
    doc: { content: '(element | opaque)+' },
    element: {
      content: 'text*',
      marks: '_',
      group: 'block',
      whitespace: 'pre',
      attrs: {
        type: { default: 'action' },
        id: { default: null },
        block: { default: null },
        summary: { default: null },
        storyline: { default: null },
        fixed: { default: false },
      },
      parseDOM: [
        { tag: 'p[data-element]', getAttrs: (dom) => {
          const t = (dom as HTMLElement).getAttribute('data-element');
          return { type: isElementType(t) ? t : 'action' };
        } },
        { tag: 'p', getAttrs: () => ({ type: 'action' }) },
        { tag: 'div', getAttrs: () => ({ type: 'action' }) },
        { tag: 'li', getAttrs: () => ({ type: 'action' }) },
        { tag: 'h1, h2, h3, h4, h5, h6', getAttrs: () => ({ type: 'action' }) },
      ],
      toDOM: (node: PMNode): DOMOutputSpec => ['p', { 'data-element': node.attrs.type as string, class: `el el-${node.attrs.type as string}` }, 0],
    },
    opaque: {
      group: 'block',
      atom: true,
      selectable: false,
      attrs: { block: { default: null } },
      toDOM: (node: PMNode): DOMOutputSpec => {
        const b = node.attrs.block as Block | null;
        const attrs = { class: `opaque opaque-${b?.kind ?? 'none'}`, contenteditable: 'false', 'data-opaque': b?.kind ?? '' };
        // Owner decision (UI): a beat is kept in the document and the file but not shown on the Script
        // canvas. It renders hidden, with no text, so it takes no space, is not read out, and holds no caret.
        if (b?.kind === 'beat') return ['div', { ...attrs, hidden: '', 'aria-hidden': 'true' }];
        const label = !b ? '' : b.kind === 'raw' ? b.text : b.kind === 'act' ? b.title : '';
        return ['div', attrs, label];
      },
    },
    text: {},
  },
  marks: {
    bold: { parseDOM: [{ tag: 'strong' }, { tag: 'b' }, { style: 'font-weight=bold' }, { style: 'font-weight=700' }], toDOM: () => ['strong', 0] },
    italic: { parseDOM: [{ tag: 'em' }, { tag: 'i' }, { style: 'font-style=italic' }], toDOM: () => ['em', 0] },
    underline: { parseDOM: [{ tag: 'u' }, { style: 'text-decoration=underline' }], toDOM: () => ['u', 0] },
  },
});

export const elementType = (node: PMNode): ElementType => node.attrs.type as ElementType;
