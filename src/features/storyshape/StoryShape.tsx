// The story shape strip: every scene as a block whose width is proportional to its length in eighths
// of a page, grouped by beat; a beat with no scenes is a fixed-width dashed gap. Lengths come from
// src/core/derive through the Outline's rows. Every block uses one fixed scale (./scale) with a floor
// that fits the highest scene number, and beats wrap onto further lines like words (US-057-AC5).
import { formatEighths } from '../../core/derive';
import type { SceneInfo } from '../../core/model';
import type { OutlineRow } from '../outline/store';
import { colourClass, NO_STORYLINE } from '../storylines';
import { blockWidth } from './scale';

export interface StoryShapeProps {
  rows: OutlineRow[];
  /** Storyline names in order of first appearance (their colours). */
  names: readonly string[];
  /** The last scene's number, from src/core/derive through the Outline's snapshot. */
  lastNumber: number;
}

/** US-057-AC3: scene number, length, and storyline; US-113-AC5: and whether it is fixed in place. */
export const blockName = (s: SceneInfo): string =>
  `Scene ${s.number}, ${formatEighths(s.eighths)} pages, ${s.storyline ?? NO_STORYLINE}${s.fixed ? ', fixed' : ''}`;

/** A fixed-width gap for a beat with no scenes. */
export const EMPTY_BEAT_GAP = '56px';

/** US-057-AC4: scrolls the scene's card into view and puts focus on it. */
function showCard(from: HTMLElement, sceneId: string) {
  const root = from.closest('.outline-content') ?? document;
  const card = [...root.querySelectorAll<HTMLElement>('.scene-card')].find((c) => c.dataset.scene === sceneId);
  if (!card) return;
  if (!card.hasAttribute('tabindex')) card.setAttribute('tabindex', '-1');
  card.scrollIntoView({ block: 'center' });
  card.focus({ preventScroll: true });
}

function Group({ row, names, lastNumber, band }: { row: OutlineRow; names: readonly string[]; lastNumber: number; band: boolean }) {
  const b = row.beat;
  // US-057-AC6: every second beat sits on a band so neighbouring beats are easy to tell apart.
  const cls = band ? 'shape-beat shape-band' : 'shape-beat';
  const name = b ? `Beat ${b.number}` : 'Unassigned';
  if (b && row.scenes.length === 0) {
    return (
      <div className={cls} style={{ flex: `0 0 ${EMPTY_BEAT_GAP}` }}>
        <div className="shape-gap" role="img" aria-label={`${name}, no scenes`} style={{ borderStyle: 'dashed' }} />
        <span className="shape-beat-name" title={b.title ? `${name}: ${b.title}` : name}>
          {name}
        </span>
      </div>
    );
  }
  return (
    <div className={cls}>
      <div className="shape-scenes">
        {row.scenes.map((s) => (
          <button
            type="button"
            key={s.id}
            className={`shape-scene ${colourClass(s.storyline, names)}`}
            data-scene={s.id}
            aria-label={blockName(s)}
            onClick={(e) => showCard(e.currentTarget, s.id)}
            title={blockName(s)}
            style={{ flex: '0 0 auto', width: `${blockWidth(s.eighths, lastNumber)}px` }}
          >
            {s.number}
          </button>
        ))}
      </div>
      <span className="shape-beat-name" title={b?.title ? `${name}: ${b.title}` : name}>
        {name}
      </span>
    </div>
  );
}

export function StoryShape({ rows, names, lastNumber }: StoryShapeProps) {
  const used = rows.some((r) => r.scenes.some((s) => s.storyline === null));
  return (
    <section className="story-shape" aria-label="Story shape">
      <div className="shape-head">
        <span className="section-label">Story shape</span>
        <span>Each block is a scene, grouped by beat. Wider means longer. Dashed means a beat with nothing written.</span>
      </div>
      <div className="shape-row">
        {rows
          .filter((r) => r.beat || r.scenes.length > 0)
          .map((r, i) => (
            <Group key={r.beat?.id ?? 'unassigned'} row={r} names={names} lastNumber={lastNumber} band={i % 2 === 1} />
          ))}
      </div>
      {/* Colour never carries meaning alone: each colour in the strip is named here. */}
      <ul className="shape-legend" aria-label="Storyline colours">
        {[...names, ...(used ? [null] : [])].map((n) => (
          <li key={n ?? ''}>
            <span className={`storyline-swatch ${colourClass(n, names)}`} aria-hidden="true" />
            {n ?? NO_STORYLINE}
          </li>
        ))}
      </ul>
    </section>
  );
}
