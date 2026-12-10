// The Outline view. It edits the open script through a script editor of its own, which the files
// controller hands the open script to, exactly as it does for the Script view: one document, one
// undo history, and no copy of scenes or beats here. The editor itself is not shown.
import { useEffect, useRef, useState } from 'react';
import type { AppContext, ViewDef } from '../../app/types';
import { createScriptEditor } from '../../features/editor';
import { filesFor } from '../../features/files/controller';
import { attachOutline, Outline, type OutlineStore } from '../../features/outline';
import { isPaper, PAPER_SETTING } from '../../features/pages';

function OutlineView({ ctx }: { ctx: AppContext }) {
  const mount = useRef<HTMLDivElement>(null);
  const [store, setStore] = useState<OutlineStore | null>(null);
  useEffect(() => {
    const chrome = { toolbar: document.createElement('div'), hints: document.createElement('div') };
    const editor = createScriptEditor(mount.current!, chrome);
    const paper = () => {
      const d = ctx.settings.get(PAPER_SETTING);
      return isPaper(d) ? d : 'letter';
    };
    const outlineStore = attachOutline(editor, { paper });
    filesFor(ctx).attach(editor);
    setStore(outlineStore);
    return () => {
      setStore(null);
      outlineStore.destroy();
      editor.destroy();
    };
  }, [ctx]);
  return (
    <section className="view view-outline" aria-label="Outline">
      <Outline store={store} />
      <div className="outline-editor" ref={mount} hidden aria-hidden="true" />
    </section>
  );
}

const view: ViewDef = { id: 'outline', label: 'Outline', order: 20, inSwitcher: true, Component: OutlineView };
export default view;
