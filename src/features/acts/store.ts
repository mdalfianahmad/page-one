// The script's act breaks, read from the editor's document: each act and the beat it stands above.
// Nothing is kept but the last result for the document in the editor.
import type { Node as PMNode } from 'prosemirror-model';
import { Plugin } from 'prosemirror-state';
import type { ActBlock, Block, BlockId } from '../../core/model';
import type { ScriptEditor } from '../editor';
import { schema } from '../editor/schema';

export interface ActInfo {
  id: BlockId;
  title: string;
  /** The first beat below the act, or null when no beat follows it. */
  beforeBeat: BlockId | null;
}

export interface ActsStore {
  snapshot(): ActInfo[];
  subscribe(listener: () => void): () => void;
  destroy(): void;
}

export function actsOf(doc: PMNode): ActInfo[] {
  const out: ActInfo[] = [];
  const waiting: ActInfo[] = [];
  doc.forEach((node) => {
    const b = node.type === schema.nodes.opaque ? (node.attrs.block as Block | null) : null;
    if (b?.kind === 'act') {
      const a: ActInfo = { id: b.id, title: (b as ActBlock).title, beforeBeat: null };
      out.push(a);
      waiting.push(a);
    } else if (b?.kind === 'beat') {
      for (const a of waiting.splice(0)) a.beforeBeat = b.id;
    }
  });
  return out;
}

export function attachActs(editor: ScriptEditor): ActsStore {
  const view = editor.view;
  const listeners = new Set<() => void>();
  let seen: PMNode | null = null;
  let snap: ActInfo[] = [];
  const refresh = () => {
    if (seen === view.state.doc) return;
    seen = view.state.doc;
    snap = actsOf(view.state.doc);
    listeners.forEach((l) => l());
  };
  const plugin = new Plugin({
    view: () => {
      refresh();
      return { update: refresh };
    },
  });
  view.setProps({ plugins: [...(view.props.plugins ?? []), plugin] });
  return {
    snapshot: () => snap,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    destroy() {
      view.setProps({ plugins: (view.props.plugins ?? []).filter((p) => p !== plugin) });
      listeners.clear();
    },
  };
}
