import { useEffect, useState, useSyncExternalStore } from 'react';
import { AssistantPanel } from '../features/assistant';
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
  const View = allViews.find((v) => v.id === current)?.Component;
  // The Start view already shows the Script view once a script is open, so a request for Script keeps it.
  useEffect(() => onShowView((id) => setCurrent((c) => (c === 'start' && id === 'script' ? c : id))), []);
  return (
    <div className="app">
      <header className="topbar">
        <div className="brand">
          <span className="mark" aria-hidden="true">1.</span>
          <span className="script-name">Page One</span>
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
