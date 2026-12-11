// Views in the switcher (Script, Outline, Title Page) edit the open script. With no script open they
// show the start screen instead, with a "No script open" line, so the writer always has New script and
// Open in front of them (US-003-AC1's start screen, reused; no copy of its actions). The view itself is
// mounted only once a script is open, so its editor is handed that script when it mounts; when another
// script replaces it, the view's editor is handed the new one at once, as the start view does, rather
// than on the next click or key (the files controller hands a script only to an editor it is attached to).
import { useEffect, useSyncExternalStore, type ComponentType } from 'react';
import { activeEditor } from '../../features/editor';
import type { AppContext } from '../../app/types';
import { filesFor } from '../../features/files/controller';
import { StartScreen } from './StartScreen';
import './start.css';

export function needsScript(View: ComponentType<{ ctx: AppContext }>, label: string): ComponentType<{ ctx: AppContext }> {
  function NeedsScript({ ctx }: { ctx: AppContext }) {
    const files = filesFor(ctx);
    const path = useSyncExternalStore(files.subscribe, () => files.state().path);
    // Runs after the view below has made its editor; a no-op when that editor already has the script.
    useEffect(() => files.attach(activeEditor()), [files, path]);
    if (path === null) return <StartScreen ctx={ctx} view={label} />;
    return <View ctx={ctx} />;
  }
  NeedsScript.displayName = `NeedsScript(${label})`;
  return NeedsScript;
}
