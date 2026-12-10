// @vitest-environment jsdom
// The export commands on the real App with fake drivers: the export dialog, the snapshot taken when export
// starts, a destination that cannot be written, and the platform's line endings. The PDF is read back and
// compared with the layout engine's pages.
import { afterEach, expect, test, vi } from 'vitest';
import { act, cleanup } from '@testing-library/react';
import { buildMenus } from '../../../src/app/menus';
import { commands } from '../../../src/app/registries';
import { layout } from '../../../src/core/layout';
import type { Doc } from '../../../src/core/model';
import { PDF_GEOMETRY } from '../../../src/features/export';
import { fixtureText } from '../../support/fixtures';
import { editor, editorLines, launch, logText, noticeTexts, placeAtEnd, settle, typeText } from '../files/support';
import { linesOf, readPdf } from './support';

// jsdom cannot fetch the bundled font URLs, so the loader reads the same files from disk. A test can hold
// it to keep an export in progress.
const gate = vi.hoisted(() => ({ wait: null as Promise<void> | null }));
vi.mock('../../../src/features/export/fonts', async () => {
  const { nodeFonts } = await import('./support');
  return {
    bundledPdfFonts: async () => {
      if (gate.wait) await gate.wait;
      return nodeFonts();
    },
  };
});

afterEach(() => {
  cleanup();
  gate.wait = null;
});

const A = '/w/scripts/late-shift.fountain';

async function open(path = A, text = fixtureText('late-shift.fountain')) {
  const app = await launch({ before: (p) => p.fs.putScript(path, text) });
  await act(async () => app.platform.window.drop(path));
  await settle();
  return app;
}

type App = Awaited<ReturnType<typeof open>>;
const command = (id: string) => {
  const c = commands().find((x) => x.id === id);
  if (!c) throw new Error(`no command ${id}`);
  return c;
};
const run = (app: App, id: string) => act(async () => void (await command(id).run(app.ctx)));
const pdfOf = (app: App, path: string) => readPdf(Uint8Array.from(app.platform.fs.textOf(path) ?? '', (c) => c.charCodeAt(0)));

/** The PDF holds the snapshot's title page, then every layout page with the layout's first line. */
async function expectPdfOf(app: App, path: string, snapshot: Doc) {
  const pages = layout(snapshot, { paper: 'letter' }).pages;
  const pdf = await pdfOf(app, path);
  expect(pdf.pages.length).toBe(pages.length + 1);
  const top = pdf.pages[1]!.height - PDF_GEOMETRY.topMargin;
  pages.forEach((p, i) => {
    const first = linesOf(pdf.pages[i + 1]!).find((l) => l.y <= top)!;
    expect(first.text.trimEnd()).toBe(p.lines.find((l) => l.kind !== 'blank')!.text);
  });
  return pdf;
}

test('US-080-AC1: Export PDF asks for a location that defaults to the script\'s folder and name with .pdf, and writes the PDF there', async () => {
  const app = await open();
  const menu = buildMenus(commands()).find((m) => m.id === 'file')!;
  expect(menu.items.map((i) => i.label)).toContain('Export PDF…');

  // Cancelled: nothing is written.
  await run(app, 'export.pdf');
  expect(app.platform.dialog.exports).toEqual([{ scriptPath: A, ext: 'pdf', defaultPath: '/w/scripts/late-shift.pdf' }]);
  expect(app.writes).not.toHaveBeenCalled();

  const before = editor().model();
  app.platform.dialog.answers = ['/w/out/late-shift.pdf'];
  await run(app, 'export.pdf');
  expect(app.platform.dialog.exports[1]).toEqual({ scriptPath: A, ext: 'pdf', defaultPath: '/w/scripts/late-shift.pdf' });
  expect(app.writes.mock.calls.map((c) => c[0])).toEqual(['/w/out/late-shift.pdf']);
  expect(app.platform.fs.textOf('/w/out/late-shift.pdf')!.startsWith('%PDF-')).toBe(true);
  await expectPdfOf(app, '/w/out/late-shift.pdf', before);
  expect(app.platform.fs.textOf(A)).toBe(fixtureText('late-shift.fountain')); // the script is untouched
  // The native dialog_export leaves the recent scripts list unchanged (src-tauri/src/commands.rs export_tests).
}, 30_000);

test('US-080-AC7: the writer keeps typing during export, and the PDF is the document as it was when export started', async () => {
  const app = await open();
  placeAtEnd(editorLines().findIndex(([type]) => type === 'action'));
  const atStart = editor().model();
  let release!: () => void;
  gate.wait = new Promise<void>((r) => (release = r));
  app.platform.dialog.answers = ['/w/scripts/late-shift.pdf'];

  let done = false;
  let exporting!: Promise<void>;
  await act(async () => {
    exporting = Promise.resolve(command('export.pdf').run(app.ctx)).then(() => void (done = true));
  });
  await settle();
  expect(app.platform.dialog.exports).toHaveLength(1);
  expect(done).toBe(false); // the export is still running (held at the fonts)

  await typeText(' TYPED WHILE EXPORTING');
  expect(editor().view.editable).toBe(true);
  expect(editorLines().some(([, text]) => text.includes('TYPED WHILE EXPORTING'))).toBe(true);
  expect(done).toBe(false);

  release();
  await act(async () => void (await exporting));
  expect(done).toBe(true);
  const pdf = await expectPdfOf(app, '/w/scripts/late-shift.pdf', atStart);
  expect(pdf.pages.flatMap((p) => p.runs.map((r) => r.text)).join('\n')).not.toContain('TYPED');
}, 30_000);

test('US-080-AC8: when the destination cannot be written, a message gives the path and the OS error text, and no partial PDF is left', async () => {
  const app = await open();
  const dest = '/w/locked/late-shift.pdf';
  app.platform.fs.putScript(dest, 'EARLIER PDF');
  app.platform.dialog.answers = [dest];
  app.platform.fs.failNext('writeAtomic', 'permission', 'Permission denied (os error 13)');
  await run(app, 'export.pdf');
  expect(app.writes.mock.calls.map((c) => c[0])).toEqual([dest]);
  const notices = noticeTexts(app.ctx).join('\n');
  expect(notices).toContain(dest);
  expect(notices).toContain('Permission denied (os error 13)');
  expect(app.platform.fs.textOf(dest)).toBe('EARLIER PDF'); // the same read as before: nothing replaced it
  expect(await logText(app.platform)).toContain('Permission denied (os error 13)');

  // A new destination that cannot be written holds no PDF bytes afterwards.
  const fresh = '/w/full/late-shift.pdf';
  app.platform.dialog.answers = [fresh];
  app.platform.fs.failNext('writeAtomic', 'disk_full', 'No space left on device (os error 28)');
  await run(app, 'export.pdf');
  expect(noticeTexts(app.ctx).join('\n')).toContain(`${fresh}`);
  expect(noticeTexts(app.ctx).join('\n')).toContain('No space left on device (os error 28)');
  expect(app.platform.fs.textOf(fresh) ?? '').not.toContain('%PDF');
  expect(editor().view.editable).toBe(true);
}, 30_000);

test('US-081-AC3: the text file\'s line endings follow the platform: CRLF on Windows, LF on macOS', async () => {
  // late-shift uses LF; on Windows the export still uses CRLF.
  const app = await open();
  app.platform.window.osName = 'windows';
  app.platform.dialog.answers = ['/w/scripts/late-shift.txt'];
  await run(app, 'export.text');
  expect(app.platform.dialog.exports.at(-1)).toEqual({ scriptPath: A, ext: 'txt', defaultPath: '/w/scripts/late-shift.txt' });
  const windows = app.platform.fs.textOf('/w/scripts/late-shift.txt')!;
  expect(windows).toContain('\r\n');
  expect(windows.replace(/\r\n/g, '')).not.toMatch(/[\r\n]/);
  cleanup();

  // messy-ai uses CRLF; on macOS the export uses LF.
  const messy = '/w/scripts/messy-ai.fountain';
  const mac = await open(messy, fixtureText('messy-ai.fountain'));
  expect(fixtureText('messy-ai.fountain')).toContain('\r\n');
  mac.platform.window.osName = 'macos';
  mac.platform.dialog.answers = ['/w/scripts/messy-ai.txt'];
  await run(mac, 'export.text');
  const lf = mac.platform.fs.textOf('/w/scripts/messy-ai.txt')!;
  expect(lf).toContain('\n');
  expect(lf).not.toContain('\r');
}, 30_000);
