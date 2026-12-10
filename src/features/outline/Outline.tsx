// The Outline view's content: the empty-beat count, one row per beat with its status, and the beat's
// scenes as cards. It renders the store's snapshot; every edit goes to the script's editor.
import { useSyncExternalStore } from 'react';
import { formatEighths, type BeatStatus } from '../../core/derive';
import type { SceneInfo } from '../../core/model';
import { TEMPLATES } from '../templates';
import type { OutlineActions } from './actions';
import { EMPTY_OUTLINE, type OutlineRow, type OutlineStore } from './store';

const STATUS_LABEL: Record<BeatStatus, string> = { no_scenes: 'No scenes', in_progress: 'In progress', done: 'Done' };
const noStore = { subscribe: () => () => {}, snapshot: () => EMPTY_OUTLINE };

export interface OutlineProps {
  store: OutlineStore | null;
  actions: OutlineActions;
}

function SceneCard({ scene }: { scene: SceneInfo }) {
  return (
    <article className="scene-card" data-scene={scene.id} aria-label={`Scene ${scene.number}`}>
      <div className="card-top">
        <span className="card-number">{scene.number}</span>
        <span className="card-heading">{scene.heading}</span>
      </div>
      <p className="card-summary">{scene.summary || 'What happens in this scene?'}</p>
      <div className="card-foot">
        <span className="card-length">{`${formatEighths(scene.eighths)} pages`}</span>
      </div>
    </article>
  );
}

function BeatRow({ row }: { row: OutlineRow }) {
  const b = row.beat;
  const label = b ? `Beat ${b.number}` : 'Unassigned';
  return (
    <section className="outline-row" aria-label={label} data-beat={b?.id ?? ''}>
      <div className="beat-column">
        {b ? (
          <>
            <div className="beat-label section-label">
              <span className="beat-number">{b.number}</span> ·{' '}
              <input className="beat-title" aria-label={`${label} title`} defaultValue={b.title} key={b.title} />
            </div>
            <p className="beat-description">{b.description}</p>
            <div className="beat-meta">
              <span className={`status-chip status-${b.status}`}>{STATUS_LABEL[b.status]}</span>
              <span className="beat-counts">{`${b.sceneIds.length} ${b.sceneIds.length === 1 ? 'scene' : 'scenes'} · ${formatEighths(b.eighths)}`}</span>
            </div>
          </>
        ) : (
          <div className="beat-label section-label">Unassigned</div>
        )}
      </div>
      <div className="card-grid">
        {row.scenes.map((s) => (
          <SceneCard key={s.id} scene={s} />
        ))}
        {b && row.scenes.length === 0 && (
          <div className="beat-empty">
            <span>Nothing written for this beat yet.</span>
          </div>
        )}
      </div>
    </section>
  );
}

export function Outline({ store, actions }: OutlineProps) {
  const s = store ?? noStore;
  const snap = useSyncExternalStore(s.subscribe, s.snapshot);
  return (
    <div className="outline-scroll">
      <div className="outline-content">
        <div className="outline-head">
          <div>
            <h1 className="view-title">Outline</h1>
            <p className="outline-intro">
              Beats are the plan. Scenes are what's written.{' '}
              <span className="outline-count" data-testid="empty-beat-count">{snap.emptyLabel}</span>
            </p>
          </div>
          {snap.beatCount === 0 && store && (
            <fieldset className="add-beats" role="group" aria-label="Add beats">
              <legend className="section-label">Add beats</legend>
              {TEMPLATES.map((t) => (
                <button key={t.id} type="button" onClick={() => actions.applyTemplate(t.id)}>
                  {t.label}
                </button>
              ))}
            </fieldset>
          )}
        </div>
        <div className="outline-rows">
          {snap.rows.map((r) => (
            <BeatRow key={r.beat?.id ?? 'unassigned'} row={r} />
          ))}
        </div>
      </div>
    </div>
  );
}
