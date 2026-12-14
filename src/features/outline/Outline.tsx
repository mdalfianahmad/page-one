// The Outline view's content: the empty-beat count, one row per beat with its status, and the beat's
// scenes as cards. It renders the store's snapshot; every edit goes to the script's editor.
import { Fragment, useLayoutEffect, useRef, useState, useSyncExternalStore, type ComponentProps, type FocusEvent, type KeyboardEvent } from 'react';
import { formatEighths } from '../../core/derive';
import type { BeatStatus, SceneInfo } from '../../core/model';
import { ActInsert, ActRow, ActToggle, type ActActions, type ActInfo, type ActsStore } from '../acts';
import { cardDrag, FixToggle, MoveMenu, rowDrop, type MoveActions } from '../outline-moves';
import { NO_STORYLINE_ACTIONS, StorylineLabel, storylineNames, Storylines, type StorylineActions } from '../storylines';
import { StoryShape } from '../storyshape';
import { TEMPLATES } from '../templates';
import { outlineActions, type OutlineActions } from './actions';
import { fitHeight, scheduleFit, watchWidth } from './grow';
import { EMPTY_OUTLINE, type OutlineRow, type OutlineStore } from './store';

const STATUS_LABEL: Record<BeatStatus, string> = { no_scenes: 'No scenes', in_progress: 'In progress', done: 'Done' };
const NO_ACTIONS = outlineActions(() => null);
const noStore = { subscribe: () => () => {}, snapshot: () => EMPTY_OUTLINE };
const NO_MOVES: MoveActions = { moveScene: () => {}, step: () => {}, fix: () => {} };

export interface OutlineProps {
  store: OutlineStore | null;
  actions: OutlineActions | null;
  /** S10 mount point: scene moves (drag and the Move menu). */
  moves?: MoveActions | null;
  /** S10 mount point: storylines. */
  storylines?: StorylineActions | null;
  /** S10 mount point: act breaks. */
  acts?: { store: ActsStore; actions: ActActions } | null;
}

const NO_ACTS: ActInfo[] = [];
const noActs = { subscribe: () => () => {}, snapshot: () => NO_ACTS };

/** S10: what the cards need besides their scene (moves, storylines). */
interface CardExtras {
  moves: MoveActions;
  rows: OutlineRow[];
  storylines: StorylineActions;
  names: string[];
}

function SceneCard({ scene, actions, extras }: { scene: SceneInfo; actions: OutlineActions; extras: CardExtras }) {
  const { moves, rows } = extras;
  return (
    <article className="scene-card" data-scene={scene.id} aria-label={`Scene ${scene.number}`} {...cardDrag(scene.id, moves.moveScene, scene.fixed)}>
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
        <StorylineLabel sceneId={scene.id} number={scene.number} storyline={scene.storyline} names={extras.names} storylines={extras.storylines} />
        <span className="card-length">{`${formatEighths(scene.eighths)} pages`}</span>
        <FixToggle sceneId={scene.id} number={scene.number} fixed={scene.fixed} moves={moves} />
        <MoveMenu sceneId={scene.id} number={scene.number} rows={rows} moves={moves} fixed={scene.fixed} />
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
    if (el instanceof HTMLTextAreaElement) fitHeight(el);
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
        if (e.currentTarget instanceof HTMLTextAreaElement) fitHeight(e.currentTarget);
        e.currentTarget.blur();
      }
    },
  };
  // Keyed by the value, so the field shows the script again after an undo or an outside change.
  return props.multiline ? (
    <GrowingText key={props.value} {...common} />
  ) : (
    <input key={props.value} type="text" {...common} />
  );
}

/** US-050-AC6: a text area as tall as its text, at any length and width, so nothing is clipped. */
function GrowingText(props: Omit<ComponentProps<'textarea'>, 'ref' | 'rows'>) {
  const ref = useRef<HTMLTextAreaElement>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    // Every field mounted in one render is measured together, before paint (one layout, not one per field).
    scheduleFit(el);
    return watchWidth(el);
  }, []);
  return <textarea ref={ref} rows={1} {...props} onInput={(e) => fitHeight(e.currentTarget)} />;
}

function BeatRow(props: { row: OutlineRow; actions: OutlineActions; extras: CardExtras; first: boolean; last: boolean }) {
  const { row, actions, extras, first, last } = props;
  const b = row.beat;
  const label = b ? `Beat ${b.number}` : 'Unassigned';
  return (
    <section className="outline-row" aria-label={label} data-beat={b?.id ?? ''} {...rowDrop(b?.id ?? null)}>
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
      <div className="card-grid">
        {row.scenes.map((s) => (
          <SceneCard key={s.id} scene={s} actions={actions} extras={extras} />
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

export function Outline({ store, actions: bound, moves, storylines, acts }: OutlineProps) {
  const s = store ?? noStore;
  const actions = bound ?? NO_ACTIONS;
  const snap = useSyncExternalStore(s.subscribe, s.snapshot);
  const [actsOn, setActsOn] = useState(false);
  const actStore = acts?.store ?? noActs;
  const actList = useSyncExternalStore(actStore.subscribe, actStore.snapshot);
  // US-059: off for a script without acts until the writer turns them on; a script with acts opens
  // with them on (AC4), and they stay on while it has any.
  const actsShown = actsOn || actList.length > 0;
  // Removing an act keeps act breaks on, even when it was the last one.
  const actActions: ActActions | null = acts
    ? {
        ...acts.actions,
        remove(id) {
          setActsOn(true);
          acts.actions.remove(id);
        },
      }
    : null;
  const actRows = (beforeBeat: string | null) =>
    actsShown && actActions ? actList.filter((a) => a.beforeBeat === beforeBeat).map((a) => <ActRow key={a.id} act={a} acts={actActions} />) : null;
  const extras: CardExtras = {
    moves: moves ?? NO_MOVES,
    rows: snap.rows,
    storylines: storylines ?? NO_STORYLINE_ACTIONS,
    names: storylineNames(snap.rows.flatMap((r) => r.scenes).sort((a, b) => a.number - b.number)),
  };
  return (
    <div className="outline-scroll">
      <div className="outline-content">
        <div className="outline-head">
          <div>
            <h1 className="view-title">Outline</h1>
            <p className="outline-intro">
              Beats are the plan. Scenes are what's written.
              {snap.emptyLabel && (
                <>
                  {' '}
                  <span className="outline-count" data-testid="empty-beat-count">
                    {snap.emptyLabel}
                  </span>
                </>
              )}
            </p>
          </div>
          {store && (
            <div className="outline-controls">
              <button type="button" aria-label="Add beat at the end" onClick={() => actions.insertBeat(null)}>
                + Beat
              </button>
              <ActToggle on={actsShown} locked={actList.length > 0} onChange={setActsOn} />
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
        {store && <StoryShape rows={snap.rows} names={extras.names} lastNumber={snap.lastSceneNumber} acts={actsShown ? actList : NO_ACTS} />}
        {store && <Storylines names={extras.names} storylines={extras.storylines} />}
        {snap.rows.length > 0 && (
          <div className="outline-columns" role="group" aria-label="Columns">
            <span className="section-label beat-column">Beats</span>
            <span className="section-label card-grid-head">Scenes</span>
          </div>
        )}
        <div className="outline-rows">
          {snap.rows.map((r) => (
            <Fragment key={r.beat?.id ?? 'unassigned'}>
              {r.beat && actRows(r.beat.id)}
              {r.beat && r.beat.number > 1 && actsShown && acts && <ActInsert beatId={r.beat.id} position={r.beat.number} acts={acts.actions} />}
              <BeatRow row={r} actions={actions} extras={extras} first={r.beat?.number === 1} last={r.beat?.number === snap.beatCount} />
            </Fragment>
          ))}
          {actRows(null)}
        </div>
      </div>
    </div>
  );
}
