// The start screen, and the host of the open script: first in view order, so it is what launch shows.
// Launch, drop, and quit handling start from src/startup/files.ts, not from this view.
import { useEffect, useSyncExternalStore } from 'react';
import type { AppContext, ViewDef } from '../../app/types';
import { activeEditor } from '../../features/editor';
import { FileNotes } from '../../features/filenotes/FileNotes';
import { filesFor } from '../../features/files/controller';
import scriptView from '../script';
import { StartScreen } from './StartScreen';
import './start.css';

function StartView({ ctx }: { ctx: AppContext }) {
  const files = filesFor(ctx);
  const { path, notes } = useSyncExternalStore(files.subscribe, files.state);
  // Runs after the Script view below has made its editor.
  useEffect(() => files.attach(activeEditor()), [files, path]);
  if (path === null) return <StartScreen ctx={ctx} />;
  const ScriptView = scriptView.Component;
  return (
    <>
      <ScriptView ctx={ctx} />
      <FileNotes notes={notes} reveal={files.reveal} />
    </>
  );
}

const view: ViewDef = { id: 'start', label: 'Start', order: 0, inSwitcher: false, Component: StartView };
export default view;
