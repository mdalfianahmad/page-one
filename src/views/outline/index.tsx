// The Outline view. It edits the open script through a script editor of its own, which the files
// controller hands the open script to, exactly as it does for the Script view: one document, one
// undo history, and no copy of scenes or beats here. The editor itself is not shown. It is mounted only
// while a script is open (needsScript).
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import type { AppContext, ViewDef } from '../../app/types';
import { actActions, attachActs, type ActActions, type ActsStore } from '../../features/acts';
import { createScriptEditor } from '../../features/editor';
import { filesFor } from '../../features/files/controller';
import { attachOutline, Outline, outlineActions, writeThisBeat, type OutlineActions, type OutlineStore } from '../../features/outline';
import { moveActions, type MoveActions } from '../../features/outline-moves';
import { isPaper, PAPER_SETTING } from '../../features/pages';
import { storylineActions, type StorylineActions } from '../../features/storylines';
import { needsScript } from '../start/NoScript';

function OutlineView({ ctx }: { ctx: AppContext }) {
  const mount = useRef<HTMLDivElement>(null);
  const files = filesFor(ctx);
  // Fields hold what they showed when made; a new script makes them again.
  const path = useSyncExternalStore(files.subscribe, () => files.state().path);
  const [bound, setBound] = useState<{ store: OutlineStore; actions: OutlineActions; moves: MoveActions; storylines: StorylineActions; acts: { store: ActsStore; actions: ActActions } } | null>(null);
  useEffect(() => {
    const chrome = { toolbar: document.createElement('div'), hints: document.createElement('div') };
    const editor = createScriptEditor(mount.current!, chrome);
    const paper = () => {
      const d = ctx.settings.get(PAPER_SETTING);
      return isPaper(d) ? d : 'letter';
    };
    const outlineStore = attachOutline(editor, { paper });
    const actStore = attachActs(editor);
    const actions = outlineActions(() => editor.view, (beatId) => writeThisBeat(ctx, beatId));
    filesFor(ctx).attach(editor);
    setBound({
      store: outlineStore,
      actions,
      moves: moveActions(() => editor.view),
      storylines: storylineActions(() => editor.view),
      acts: { store: actStore, actions: actActions(() => editor.view) },
    });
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
      setBound(null);
      outlineStore.destroy();
      actStore.destroy();
      editor.destroy();
    };
  }, [ctx]);
  return (
    <section className="view view-outline" aria-label="Outline">
      <Outline
        key={path ?? ''}
        store={bound?.store ?? null}
        actions={bound?.actions ?? null}
        moves={bound?.moves ?? null}
        storylines={bound?.storylines ?? null}
        acts={bound?.acts ?? null}
      />
      <div className="outline-editor" ref={mount} hidden aria-hidden="true" />
    </section>
  );
}

const view: ViewDef = { id: 'outline', label: 'Outline', order: 20, inSwitcher: true, Component: needsScript(OutlineView, 'Outline') };
export default view;
