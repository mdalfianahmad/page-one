// The Storylines panel: every storyline in the script, in order of first appearance, to rename or delete.
import type { StorylineActions } from './actions';
import { colourClass } from './colours';

export function Storylines({ names, storylines }: { names: readonly string[]; storylines: StorylineActions }) {
  return (
    <section className="storylines" aria-label="Storylines">
      <h2 className="section-label">Storylines</h2>
      {names.length === 0 ? (
        <p className="storylines-empty">No storylines yet. Give a scene one from its card.</p>
      ) : (
        <ul className="storyline-list">
          {names.map((name) => (
            <li key={name} className="storyline-item">
              <span className={`storyline-swatch ${colourClass(name, names)}`} aria-hidden="true" />
              <input
                key={name}
                className="storyline-name"
                type="text"
                aria-label={`Storyline ${name} name`}
                defaultValue={name}
                onBlur={(e) => {
                  const v = e.currentTarget.value;
                  e.currentTarget.value = name;
                  if (v !== name) storylines.rename(name, v);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    e.currentTarget.blur();
                  } else if (e.key === 'Escape') {
                    e.currentTarget.value = name;
                    e.currentTarget.blur();
                  }
                }}
              />
              <button type="button" aria-label={`Delete storyline ${name}`} onClick={() => storylines.remove(name)}>
                Delete
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
