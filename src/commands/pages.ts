// View menu: paper size of the open script, and zoom.
import type { AppContext, CommandDef } from '../app/types';
import { activePages, PAPER_LABELS, stepZoom, ZOOM_SETTING } from '../features/pages';
import type { Paper } from '../core/model';

const zoomTo = (ctx: AppContext, z: number) => ctx.settings.set(ZOOM_SETTING, z);
const zoom = (ctx: AppContext) => ctx.settings.get<number>(ZOOM_SETTING);
const paperCommand = (paper: Paper, order: number): CommandDef => ({
  id: `pages.paper-${paper}`,
  label: `Paper: ${PAPER_LABELS[paper]}`,
  menu: 'view',
  order,
  enabled: () => activePages() !== null,
  run: () => activePages()?.setPaper(paper),
});

const pageCommands: CommandDef[] = [
  { id: 'pages.zoom-in', label: 'Zoom in', menu: 'view', order: 50, run: (ctx) => zoomTo(ctx, stepZoom(zoom(ctx), 1)) },
  { id: 'pages.zoom-out', label: 'Zoom out', menu: 'view', order: 51, run: (ctx) => zoomTo(ctx, stepZoom(zoom(ctx), -1)) },
  { id: 'pages.zoom-reset', label: 'Actual size', menu: 'view', order: 52, run: (ctx) => zoomTo(ctx, 100) },
  paperCommand('letter', 60),
  paperCommand('a4', 61),
];

export default pageCommands;
