import { useEffect, useState, useSyncExternalStore } from 'react';
import { AssistantPanel } from '../features/assistant';
import { filesFor } from '../features/files/controller';
import { NoticeRegion } from '../ui/notices/NoticeRegion';
import { MenuBar } from './MenuBar';
import { buildMenus } from './menus';
import { systemMenuFor } from './nativeMenu';
import { commands, views } from './registries';
import { onShowView } from './showView';
import type { AppContext } from './types';

export function App({ ctx }: { ctx: AppContext }) {
  const allViews = views();
  const [current, setCurrent] = useState(allViews[0]?.id ?? '');
  const systemMenu = systemMenuFor(ctx);
  const onSystemBar = useSyncExternalStore(systemMenu.subscribe, systemMenu.get);
  const files = filesFor(ctx);
  const path = useSyncExternalStore(files.subscribe, () => files.state().path);
  // US-099-AC6: only macOS uses the top bar as the title bar; elsewhere the system title bar drags the window.
  const [os, setOs] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    void ctx.platform.window.os().then((name) => live && setOs(name));
    return () => {
      live = false;
    };
  }, [ctx]);
  const drag = os === 'macos' ? { 'data-tauri-drag-region': '' } : {};
  const View = allViews.find((v) => v.id === current)?.Component;
  // The Start view already shows the Script view once a script is open, so a request for Script keeps it.
  useEffect(() => onShowView((id) => setCurrent((c) => (c === 'start' && id === 'script' ? c : id))), []);
  return (
    <div className="app">
      {/* US-099-AC6: on macOS this is the only title bar; it drags the window, and the window buttons sit at its left. */}
      <div className="window-strip" {...drag} />
      <header className="topbar" {...drag}>
        {/* Tauri drags only from the element carrying the attribute, not its children, so each one has it. */}
        <div className="brand" {...drag}>
          <span className="mark" aria-hidden="true" {...drag}>1.</span>
          <span className="script-name" {...drag}>{scriptTitle(path)}</span>
        </div>
        <div className="switcher" role="group" aria-label="View">
          {allViews
            .filter((v) => v.inSwitcher)
            .map((v) => (
              <button key={v.id} type="button" aria-pressed={v.id === current} onClick={() => setCurrent(v.id)}>
                {v.label}
              </button>
            ))}
        </div>
        {/* On macOS the menus are in the system menu bar instead (US-099-AC1). */}
        {!onSystemBar && <MenuBar menus={buildMenus(commands())} ctx={ctx} />}
      </header>
      <main className="workspace">{View && <View ctx={ctx} />}</main>
      <footer className="statusbar" />
      <AssistantPanel ctx={ctx} />
      <NoticeRegion store={ctx.notices} />
    </div>
  );
}

/** The open script's file name without its folder or `.fountain`, or "Page One" with none open. */
export function scriptTitle(path: string | null): string {
  if (!path) return 'Page One';
  const name = path.split(/[\\/]/).pop() ?? path;
  return name.replace(/\.fountain$/i, '') || 'Page One';
}
