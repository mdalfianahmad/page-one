// The scene navigator beside the script (US-031). Appearance: DESIGN.md → Script, design/Main.dc.html.
// Below a window width of 1100 it is hidden until its toolbar button opens it over the page (CSS).
import { useSyncExternalStore } from 'react';
import { EMPTY_NAVIGATOR, type NavigatorStore } from './store';

const noop = () => () => {};

export function Navigator({ store, open, onClose }: { store: NavigatorStore | null; open: boolean; onClose(): void }) {
  const s = useSyncExternalStore(store ? store.subscribe : noop, () => (store ? store.snapshot() : EMPTY_NAVIGATOR));
  return (
    <aside
      id="scene-navigator"
      className={open ? 'navigator navigator-open' : 'navigator'}
      aria-label="Scenes"
      onKeyDown={(e) => {
        if (e.key === 'Escape' && open) onClose();
      }}
    >
      <div className="nav-header">
        <span className="nav-label">Scenes</span>
        <span className="nav-count">{s.sceneCount}</span>
      </div>
      <ol className="nav-beats">
        {s.groups.map((g) => (
          <li key={g.beat?.id ?? 'unassigned'} className="nav-beat" data-beat={g.beat?.id ?? 'unassigned'}>
            {(g.beat || s.groups.length > 1) && <div className={g.beat ? 'nav-beat-title nav-beat-named' : 'nav-beat-title'}>{g.beat ? `Beat: ${g.beat.title}` : 'Unassigned'}</div>}
            {g.scenes.length === 0 ? (
              <p className="nav-empty">No scenes</p>
            ) : (
              <ol className="nav-scenes">
                {g.scenes.map((sc) => (
                  <li key={sc.id}>
                    <button
                      type="button"
                      className="nav-scene"
                      data-scene={sc.id}
                      aria-current={sc.id === s.current ? 'true' : undefined}
                      aria-label={`Scene ${sc.number}, ${sc.heading}, page ${sc.page}`}
                      onClick={() => {
                        store?.select(sc.id);
                        onClose();
                      }}
                    >
                      <span className="nav-number">{sc.number}</span>
                      <span className="nav-text">
                        <span className="nav-heading">{sc.heading}</span>
                        <span className="nav-summary">{sc.summary || 'No summary yet'}</span>
                      </span>
                      <span className="nav-page">{sc.page}</span>
                    </button>
                  </li>
                ))}
              </ol>
            )}
          </li>
        ))}
      </ol>
    </aside>
  );
}
