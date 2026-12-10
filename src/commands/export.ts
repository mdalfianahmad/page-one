// File menu: export the open script as PDF (US-080) or formatted plain text (US-081).
import type { CommandDef } from '../app/types';
import { canExport, exportScript } from '../features/export/run';

const exportCommands: CommandDef[] = [
  { id: 'export.pdf', label: 'Export PDF…', menu: 'file', order: 40, enabled: canExport, run: (ctx) => exportScript(ctx, 'pdf') },
  { id: 'export.text', label: 'Export plain text…', menu: 'file', order: 41, enabled: canExport, run: (ctx) => exportScript(ctx, 'txt') },
];

export default exportCommands;
