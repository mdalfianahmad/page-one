import type { ViewDef } from '../../app/types';

function OutlineView() {
  return (
    <section className="view view-outline" aria-label="Outline">
      <h1 className="view-title">Outline</h1>
    </section>
  );
}

const view: ViewDef = { id: 'outline', label: 'Outline', order: 20, inSwitcher: true, Component: OutlineView };
export default view;
