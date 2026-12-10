// The Outline view's content: the empty-beat count, one row per beat with its status, and the beat's
// scenes as cards. It renders the store's snapshot; every edit goes to the script's editor.
import { useSyncExternalStore, type FocusEvent, type KeyboardEvent } from 'react';
import { formatEighths } from '../../core/derive';
import type { BeatStatus, SceneInfo } from '../../core/model';
import { cardDrag, MoveMenu, rowDrop, type MoveActions } from '../outline-moves';
import { TEMPLATES } from '../templates';
import { outlineActions, type OutlineActions } from './actions';
import { EMPTY_OUTLINE, type OutlineRow, type OutlineStore } from './store';

const STATUS_LABEL: Record<BeatStatus, string> = { no_scenes: 'No scenes', in_progress: 'In progress', done: 'Done' };
const NO_ACTIONS = outlineActions(() => null);
const noStore = { subscribe: () => () => {}, snapshot: () => EMPTY_OUTLINE };
const NO_MOVES: MoveActions = { moveScene: () => {}, step: () => {} };

export interface OutlineProps {
  store: OutlineStore | null;
  actions: OutlineActions | null;
  /** S10 mount point: scene moves (drag and the Move menu). */
  moves?: MoveActions | null;
}

function SceneCard({ scene, actions, moves, rows }: { scene: SceneInfo; actions: OutlineActions; moves: MoveActions; rows: OutlineRow[] }) {
  return (
    <article className="scene-card" data-scene={scene.id} aria-label={`Scene ${scene.number}`} {...cardDrag(scene.id, moves.moveScene)}>
      <div className="card-top">
        <span className="card-number">{scene.number}</span>
        <span className="card-heading">{scene.heading}</span>
      </div>
      <Field
        className="card-summary"
        label={`Scene ${scene.number} summary`}
        value={scene.summary}
        placeholder="What happens in this scene?"
        multiline
        onCommit={(v) => actions.setSummary(scene.id, v)}
      />
      <div className="card-foot">
        <span className="card-length">{`${formatEighths(scene.eighths)} pages`}</span>
        <MoveMenu sceneId={scene.id} number={scene.number} rows={rows} moves={moves} />
      </div>
    </article>
  );
}

/** A text field that changes the script when the writer leaves it (or presses Enter): one undo step per edit. */
function Field(props: { className: string; label: string; value: string; placeholder?: string; multiline?: boolean; onCommit(value: string): void }) {
  const commit = (el: HTMLInputElement | HTMLTextAreaElement) => {
    const value = el.value;
    // A change remounts the field with the script's new value; a refused or empty-handed one shows the old value again.
    el.value = props.value;
    if (value !== props.value) props.onCommit(value);
  };
  const common = {
    className: props.className,
    'aria-label': props.label,
    defaultValue: props.value,
    placeholder: props.placeholder,
    onBlur: (e: FocusEvent<HTMLInputElement | HTMLTextAreaElement>) => commit(e.currentTarget),
    onKeyDown: (e: KeyboardEvent<HTMLInputElement | HTMLTextAreaElement>) => {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        e.currentTarget.blur();
      } else if (e.key === 'Escape') {
        e.currentTarget.value = props.value;
        e.currentTarget.blur();
      }
    },
  };
  // Keyed by the value, so the field shows the script again after an undo or an outside change.
  return props.multiline ? <textarea key={props.value} rows={2} {...common} /> : <input key={props.value} type="text" {...common} />;
}

function BeatRow(props: { row: OutlineRow; rows: OutlineRow[]; actions: OutlineActions; moves: MoveActions; first: boolean; last: boolean }) {
  const { row, rows, actions, moves, first, last } = props;
  const b = row.beat;
  const label = b ? `Beat ${b.number}` : 'Unassigned';
  return (
    <section className="outline-row" aria-label={label} data-beat={b?.id ?? ''}>
      <div className="beat-column">
        {b ? (
          <>
            <div className="beat-label section-label">
              <span className="beat-number">{b.number}</span> ·{' '}
              <Field className="beat-title" label={`${label} title`} value={b.title} onCommit={(v) => actions.renameBeat(b.id, v)} />
            </div>
            <Field
              className="beat-description"
              label={`${label} description`}
              value={b.description}
              placeholder="What is this beat about?"
              multiline
              onCommit={(v) => actions.describeBeat(b.id, v)}
            />
            <div className="beat-meta">
              <span className={`status-chip status-${b.status}`}>{STATUS_LABEL[b.status]}</span>
              <label className="beat-done">
                <input
                  type="checkbox"
                  aria-label={`${label} done`}
                  checked={b.status === 'done'}
                  disabled={b.sceneIds.length === 0}
                  onChange={(e) => actions.setDone(b, e.currentTarget.checked)}
                />
                Done
              </label>
              <span className="beat-counts">{`${b.sceneIds.length} ${b.sceneIds.length === 1 ? 'scene' : 'scenes'} · ${formatEighths(b.eighths)}`}</span>
            </div>
            <div className="beat-actions">
              <button type="button" aria-label={`Add beat above beat ${b.number}`} onClick={() => actions.insertBeat(b.id)}>
                Add above
              </button>
              <button type="button" aria-label={`Move beat ${b.number} up`} disabled={first} onClick={() => actions.moveBeat(b.id, -1)}>
                Up
              </button>
              <button type="button" aria-label={`Move beat ${b.number} down`} disabled={last} onClick={() => actions.moveBeat(b.id, 1)}>
                Down
              </button>
              <button type="button" aria-label={`Delete beat ${b.number}`} onClick={() => actions.deleteBeat(b.id)}>
                Delete
              </button>
            </div>
          </>
        ) : (
          <div className="beat-label section-label">Unassigned</div>
        )}
      </div>
      <div className="card-grid" {...rowDrop(b?.id ?? null, moves.moveScene)}>
        {row.scenes.map((s) => (
          <SceneCard key={s.id} scene={s} actions={actions} moves={moves} rows={rows} />
        ))}
        {b && row.scenes.length === 0 && (
          <div className="beat-empty">
            <span>Nothing written for this beat yet.</span>
            <button type="button" className="primary" onClick={() => actions.writeThisBeat(b.id)}>
              Write this beat
            </button>
          </div>
        )}
      </div>
    </section>
  );
}

export function Outline({ store, actions: bound, moves: boundMoves }: OutlineProps) {
  const s = store ?? noStore;
  const actions = bound ?? NO_ACTIONS;
  const moves = boundMoves ?? NO_MOVES;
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
          {store && (
            <div className="outline-controls">
              <button type="button" aria-label="Add beat at the end" onClick={() => actions.insertBeat(null)}>
                + Beat
              </button>
            </div>
          )}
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
            <BeatRow
              key={r.beat?.id ?? 'unassigned'}
              row={r}
              rows={snap.rows}
              actions={actions}
              moves={moves}
              first={r.beat?.number === 1}
              last={r.beat?.number === snap.beatCount}
            />
          ))}
        </div>
      </div>
    </div>
  );
}
