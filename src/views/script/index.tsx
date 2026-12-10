import type { ViewDef } from '../../app/types';

// Placeholder until the script editor exists: a plain text area so focus and typing can be tested.
function ScriptView() {
  return (
    <section className="view view-script" aria-label="Script">
      <h1 className="visually-hidden">Script</h1>
      <div className="page">
        <textarea className="probe-editor" data-testid="probe-editor" aria-label="Script text" spellCheck={false} />
      </div>
    </section>
  );
}

const view: ViewDef = { id: 'script', label: 'Script', order: 10, inSwitcher: true, Component: ScriptView };
export default view;
