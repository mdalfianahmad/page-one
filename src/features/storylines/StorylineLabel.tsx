// The storyline label on a scene card: the storyline's name, and a picker to change it. "New
// storyline…" names a new storyline and gives it to this scene (a storyline exists while a scene uses it).
import { useState } from 'react';
import type { BlockId } from '../../core/model';
import { colourClass } from './colours';
import { NO_STORYLINE } from './list';
import type { StorylineActions } from './actions';

const NONE = '';
const NEW = '\u0000new';

export interface StorylineLabelProps {
  sceneId: BlockId;
  number: number;
  storyline: string | null;
  names: readonly string[];
  storylines: StorylineActions;
}

export function StorylineLabel({ sceneId, number, storyline, names, storylines }: StorylineLabelProps) {
  const [naming, setNaming] = useState(false);
  if (naming) {
    const done = (value: string | null) => {
      setNaming(false);
      if (value !== null && value.trim()) storylines.assign(sceneId, value);
    };
    return (
      <input
        className="storyline-new"
        type="text"
        autoFocus
        aria-label={`Scene ${number} new storyline`}
        placeholder="Storyline name"
        onBlur={(e) => done(e.currentTarget.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            done(e.currentTarget.value);
          } else if (e.key === 'Escape') done(null);
        }}
      />
    );
  }
  return (
    <span className="storyline-pick">
      <span className="storyline-label">
        <span className={`storyline-swatch ${colourClass(storyline, names)}`} aria-hidden="true" />
        {storyline ?? NO_STORYLINE}
      </span>
      <select
        className="storyline-select"
        aria-label={`Scene ${number} storyline`}
        value={storyline ?? NONE}
        onKeyDown={(e) => {
          // A picker has no undo of its own: the keys undo the script, as elsewhere in the Outline.
          if (!(e.ctrlKey || e.metaKey) || e.altKey) return;
          const key = e.key.toLowerCase();
          if (key === 'z' && !e.shiftKey) storylines.undo();
          else if ((key === 'z' && e.shiftKey) || key === 'y') storylines.redo();
          else return;
          e.preventDefault();
        }}
        onChange={(e) => {
          const v = e.currentTarget.value;
          if (v === NEW) setNaming(true);
          else storylines.assign(sceneId, v === NONE ? null : v);
        }}
      >
        <option value={NONE}>{NO_STORYLINE}</option>
        {names.map((n) => (
          <option key={n} value={n}>
            {n}
          </option>
        ))}
        <option value={NEW}>New storyline…</option>
      </select>
    </span>
  );
}
