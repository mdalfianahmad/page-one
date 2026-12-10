import type { ViewDef } from '../../app/types';

function TitlePageView() {
  return (
    <section className="view view-title-page" aria-label="Title Page">
      <h1 className="view-title">Title Page</h1>
    </section>
  );
}

const view: ViewDef = { id: 'title', label: 'Title Page', order: 30, inSwitcher: true, Component: TitlePageView };
export default view;
