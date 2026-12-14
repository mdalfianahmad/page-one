// US-113: the card's Fix toggle. A fixed scene shows a lock and "Fixed", and no Outline control moves it.
import type { BlockId } from '../../core/model';
import type { MoveActions } from './actions';

export interface FixToggleProps {
  sceneId: BlockId;
  number: number;
  fixed: boolean;
  moves: MoveActions;
}

/** A closed padlock when fixed, an open one when not (12px, drawn in the text colour). */
function Lock({ closed }: { closed: boolean }) {
  return (
    <svg className={closed ? 'fixed-lock' : 'fix-lock-open'} width="12" height="12" viewBox="0 0 12 12" aria-hidden="true" focusable="false">
      <rect x="2" y="5.5" width="8" height="5.5" rx="1.2" fill="currentColor" />
      <path d={closed ? 'M3.8 5.5V4a2.2 2.2 0 0 1 4.4 0v1.5' : 'M3.8 5.5V4a2.2 2.2 0 0 1 4.3-.7'} fill="none" stroke="currentColor" strokeWidth="1.3" />
    </svg>
  );
}

export function FixToggle({ sceneId, number, fixed, moves }: FixToggleProps) {
  return (
    <button
      type="button"
      className="fix-button"
      aria-label={`Fix scene ${number} in place`}
      aria-pressed={fixed}
      title={fixed ? 'Fixed in place. Press to let it move again.' : 'Fix this scene in place so it is not moved'}
      onClick={() => moves.fix(sceneId, !fixed)}
    >
      <Lock closed={fixed} />
      {fixed ? 'Fixed' : 'Fix'}
    </button>
  );
}
