// The Outline view. It edits the open script through a script editor of its own, which the files
// controller hands the open script to, exactly as it does for the Script view: one document, one
// undo history, and no copy of scenes or beats here. The editor itself is not shown.
import { useEffect, useMemo, useRef, useState } from 'react';
import type { EditorView } from 'prosemirror-view';
import type { AppContext, ViewDef } from '../../app/types';
import { createScriptEditor } from '../../features/editor';
import { filesFor } from '../../features/files/controller';
import { attachOutline, Outline, outlineActions, type OutlineStore } from '../../features/outline';
import { isPaper, PAPER_SETTING } from '../../features/pages';

function OutlineView({ ctx }: { ctx: AppContext }) {
  const mount = useRef<HTMLDivElement>(null);
  const [store, setStore] = useState<OutlineStore | null>(null);
  const editorView = useRef<EditorView | null>(null);
  const actions = useMemo(() => outlineActions(() => editorView.current), []);
  useEffect(() => {
    const chrome = { toolbar: document.createElement('div'), hints: document.createElement('div') };
    const editor = createScriptEditor(mount.current!, chrome);
    const paper = () => {
      const d = ctx.settings.get(PAPER_SETTING);
      return isPaper(d) ? d : 'letter';
    };
    const outlineStore = attachOutline(editor, { paper });
    editorView.current = editor.view;
    filesFor(ctx).attach(editor);
    setStore(outlineStore);
    // US-051-AC5: undo and redo of the script's one history, unless a text field has the keys.
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (!(e.ctrlKey || e.metaKey) || e.altKey || (t && (t.closest('input, textarea, select, [contenteditable="true"]') !== null))) return;
      const key = e.key.toLowerCase();
      if (key === 'z' && !e.shiftKey) actions.undo();
      else if ((key === 'z' && e.shiftKey) || key === 'y') actions.redo();
      else return;
      e.preventDefault();
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      setStore(null);
      editorView.current = null;
      outlineStore.destroy();
      editor.destroy();
    };
  }, [ctx, actions]);
  return (
    <section className="view view-outline" aria-label="Outline">
      <Outline store={store} actions={actions} />
      <div className="outline-editor" ref={mount} hidden aria-hidden="true" />
    </section>
  );
}

const view: ViewDef = { id: 'outline', label: 'Outline', order: 20, inSwitcher: true, Component: OutlineView };
export default view;
