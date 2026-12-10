import { useEffect, useRef } from 'react';
import type { AppContext, ViewDef } from '../../app/types';
import { createScriptEditor, type ScriptEditor } from '../../features/editor';
import './script.css';

declare global {
  interface Window {
    /** Browser-test hook, present only with the fake platform drivers. */
    __pageOneEditor?: ScriptEditor;
  }
}

function ScriptView({ ctx }: { ctx: AppContext }) {
  const toolbar = useRef<HTMLDivElement>(null);
  const mount = useRef<HTMLDivElement>(null);
  const hints = useRef<HTMLDivElement>(null);
  const fake = ctx.platform.kind === 'fake';
  useEffect(() => {
    const editor = createScriptEditor(mount.current!, { toolbar: toolbar.current!, hints: hints.current! });
    if (fake) window.__pageOneEditor = editor;
    return () => {
      if (window.__pageOneEditor === editor) delete window.__pageOneEditor;
      editor.destroy();
    };
  }, [fake]);
  return (
    <section className="view view-script" aria-label="Script">
      <h1 className="visually-hidden">Script</h1>
      <div className="script-toolbar" role="toolbar" aria-label="Formatting" ref={toolbar} />
      <div className="script-scroll">
        <div className="page script-page" ref={mount} />
        {fake && (
          // Test probe kept for the shell's notice test (US-094-AC1); never shown with the real drivers.
          <textarea className="probe-editor" data-testid="probe-editor" aria-label="Test probe" spellCheck={false} />
        )}
      </div>
      <div className="key-hints" data-testid="key-hints" aria-label="Next element" ref={hints} />
    </section>
  );
}

const view: ViewDef = { id: 'script', label: 'Script', order: 10, inSwitcher: true, Component: ScriptView };
export default view;
