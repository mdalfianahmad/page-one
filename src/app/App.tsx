import { useState } from 'react';
import { NoticeRegion } from '../ui/notices/NoticeRegion';
import { MenuBar } from './MenuBar';
import { buildMenus } from './menus';
import { commands, views } from './registries';
import type { AppContext } from './types';

export function App({ ctx }: { ctx: AppContext }) {
  const allViews = views();
  const [current, setCurrent] = useState(allViews[0]?.id ?? '');
  const View = allViews.find((v) => v.id === current)?.Component;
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
        <MenuBar menus={buildMenus(commands())} ctx={ctx} />
      </header>
      <main className="workspace">{View && <View ctx={ctx} />}</main>
      <footer className="statusbar" />
      <NoticeRegion store={ctx.notices} />
    </div>
  );
}
