// The export commands (US-080, US-081): a snapshot of the open script is taken when export starts, the
// writer picks a location in the export dialog (the script's folder and name, US-080-AC1), and the file is
// written through the atomic write command, so a failed export leaves no partial file (US-080-AC8).
import type { AppContext } from '../../app/types';
import type { Doc, Eol, Paper } from '../../core/model';
import type { ExportExt, OsName } from '../../platform/types';
import { activeEditor } from '../editor';
import { filesFor } from '../files/controller';
import { activePages } from '../pages';
import { bundledPdfFonts } from './fonts';
import { exportPdfText } from './pdf';
import { formatPlainText } from './text';

/** Line endings of the text file follow the platform (US-081-AC3). */
export const eolFor = (os: OsName): Eol => (os === 'windows' ? '\r\n' : '\n');

const message = (e: unknown) => (e instanceof Error ? e.message : String(e));

/** True while a script is open in the editor. */
export const canExport = (ctx: AppContext): boolean => filesFor(ctx).state().path !== null && activeEditor() !== null;

export async function exportScript(ctx: AppContext, ext: ExportExt): Promise<void> {
  const scriptPath = filesFor(ctx).state().path;
  const editor = activeEditor();
  if (!scriptPath || !editor) return;
  // The snapshot (US-080-AC7): a deep copy taken now, so typing during the export changes nothing in it.
  const snapshot = JSON.parse(JSON.stringify(editor.model())) as Doc;
  const paper: Paper = activePages()?.paper() ?? snapshot.paper ?? 'letter';
  const { platform, notices } = ctx;
  let dest: string | null = null;
  try {
    dest = await platform.dialog.exportFile(scriptPath, ext);
    if (!dest) return;
    const text =
      ext === 'pdf'
        ? await exportPdfText(snapshot, { paper, fonts: await bundledPdfFonts() })
        : formatPlainText(snapshot, { paper, eol: eolFor(await platform.window.os()) });
    await platform.fs.writeAtomic(dest, text);
    notices.show({ key: 'export', text: `Exported to ${dest}` });
  } catch (e) {
    const where = dest ?? scriptPath;
    notices.show({ key: 'export', tone: 'error', text: `Could not export to ${where}: ${message(e)}` });
    void platform.log.event({ type: 'error', area: 'fs', error: `export ${where}: ${message(e)}` });
  }
}
