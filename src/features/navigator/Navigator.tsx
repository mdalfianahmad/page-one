// The scene navigator beside the script (US-031). Appearance: DESIGN.md → Script, design/Main.dc.html.
// Below a window width of 1100 it is hidden until its toolbar button opens it over the page (CSS).
// Beats and scene summaries fold (US-031-AC5..AC7); what is folded is kept in a FoldMemory (fold.ts).
import { useState, useSyncExternalStore } from 'react';
import { createFoldMemory, type FoldMemory } from './fold';
import { EMPTY_NAVIGATOR, type NavigatorStore } from './store';

const noop = () => () => {};
const UNASSIGNED = 'unassigned';

function Chevron({ open }: { open: boolean }) {
  return (
    <svg className={open ? 'nav-chevron nav-chevron-open' : 'nav-chevron'} aria-hidden="true" width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
      <path d="M4.5 2.5L8 6l-3.5 3.5" />
    </svg>
  );
}

function toggled(set: ReadonlySet<string>, id: string): Set<string> {
  const next = new Set(set);
  if (next.has(id)) next.delete(id);
  else next.add(id);
  return next;
}

const sceneWord = (n: number) => (n === 0 ? 'No scenes' : n === 1 ? '1 scene' : `${n} scenes`);

export function Navigator({
  store,
  open,
  onClose,
  fold,
}: {
  store: NavigatorStore | null;
  open: boolean;
  onClose(): void;
  /** Where folds are kept and the open script's identity. Without it, folds last as long as this component. */
  fold?: { memory: FoldMemory; key: string | null };
}) {
  const s = useSyncExternalStore(store ? store.subscribe : noop, () => (store ? store.snapshot() : EMPTY_NAVIGATOR));
  const [own] = useState(createFoldMemory);
  const memory = fold?.memory ?? own;
  const key = fold ? fold.key : null;
  const folds = useSyncExternalStore(memory.subscribe, () => memory.view(key));
  const closedBeats = folds.beats;
  const closedScenes = folds.scenes;
  const setClosedBeats = (f: (c: ReadonlySet<string>) => ReadonlySet<string>) => memory.set(key, f(folds.beats), folds.scenes);
  const setClosedScenes = (f: (c: ReadonlySet<string>) => ReadonlySet<string>) => memory.set(key, folds.beats, f(folds.scenes));
  const showTitles = s.groups.some((g) => g.beat) || s.groups.length > 1;
  const groupIds = showTitles ? s.groups.map((g) => g.beat?.id ?? UNASSIGNED) : [];
  const summarised = s.groups.flatMap((g) => g.scenes.filter((sc) => sc.summary).map((sc) => sc.id));
  const canFold = groupIds.length + summarised.length > 0;
  // "Expand all" once everything that can fold is folded: every beat and every summary.
  const allFolded = canFold && groupIds.every((id) => closedBeats.has(id)) && summarised.every((id) => closedScenes.has(id));
  const foldAll = (shut: boolean) => {
    memory.set(key, shut ? new Set(groupIds) : new Set(), shut ? new Set(s.groups.flatMap((g) => g.scenes.map((sc) => sc.id))) : new Set());
  };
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
        <span className="nav-header-end">
          {canFold && (
            <button type="button" className="nav-fold-all" onClick={() => foldAll(!allFolded)}>
              {allFolded ? 'Expand all' : 'Collapse all'}
            </button>
          )}
          <span className="nav-count">{s.sceneCount}</span>
        </span>
      </div>
      <ol className="nav-beats">
        {s.groups.map((g) => {
          const id = g.beat?.id ?? UNASSIGNED;
          const folded = showTitles && closedBeats.has(id);
          const holdsCurrent = s.current !== null && g.scenes.some((sc) => sc.id === s.current);
          return (
            <li key={id} className="nav-beat" data-beat={id}>
              {showTitles && (
                <div className="nav-beat-row">
                  <button
                    type="button"
                    className="nav-beat-toggle"
                    aria-expanded={!folded}
                    data-current={folded && holdsCurrent ? 'true' : undefined}
                    onClick={() => setClosedBeats((c) => toggled(c, id))}
                  >
                    <Chevron open={!folded} />
                    <span className={g.beat ? 'nav-beat-title nav-beat-named' : 'nav-beat-title'}>{g.beat ? `Beat: ${g.beat.title}` : 'Unassigned'}</span>
                  </button>
                  {folded && <span className="nav-beat-hidden">{sceneWord(g.scenes.length)}</span>}
                </div>
              )}
              {folded ? null : g.scenes.length === 0 ? (
                <p className="nav-empty">No scenes</p>
              ) : (
                <ol className="nav-scenes">
                  {g.scenes.map((sc) => {
                    const short = closedScenes.has(sc.id);
                    return (
                      <li key={sc.id} className="nav-scene-row">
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
                            {!short && <span className="nav-summary">{sc.summary || 'No summary yet'}</span>}
                          </span>
                          <span className="nav-page">{sc.page}</span>
                        </button>
                        {sc.summary && (
                          <button
                            type="button"
                            className="nav-summary-toggle"
                            aria-label={`Summary of scene ${sc.number}`}
                            aria-expanded={!short}
                            onClick={() => setClosedScenes((c) => toggled(c, sc.id))}
                          >
                            <Chevron open={!short} />
                          </button>
                        )}
                      </li>
                    );
                  })}
                </ol>
              )}
            </li>
          );
        })}
      </ol>
    </aside>
  );
}
