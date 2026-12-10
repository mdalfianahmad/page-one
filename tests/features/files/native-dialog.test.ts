// The native halves of the New and Open flows: `dialog_open_script` and `dialog_save_script` in
// src-tauri/src/commands.rs. The app crate needs the desktop webview libraries to compile, so these
// tests read the command source (a proxy); the CI `app` job compiles it, and a person checks the real
// dialogs in the built app.
import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';

const src = readFileSync(new URL('../../../src-tauri/src/commands.rs', import.meta.url), 'utf8');
const lib = readFileSync(new URL('../../../src-tauri/src/lib.rs', import.meta.url), 'utf8');

/** The command's signature and body: from its `#[tauri::command]` line to the closing brace. */
function command(name: string): { signature: string; body: string } {
  const start = src.search(new RegExp(`#\\[tauri::command\\]\\s*pub (async )?fn ${name}\\(`));
  expect(start, `${name} is a #[tauri::command]`).toBeGreaterThanOrEqual(0);
  const end = src.indexOf('\n}\n', start);
  const text = src.slice(start, end + 2);
  const open = text.indexOf('{');
  return { signature: text.slice(0, open), body: text.slice(open) };
}

test('US-011-AC1: Open works from the file dialog: dialog_open_script shows the system open dialog for .fountain files and grants the chosen path natively', () => {
  const { signature, body } = command('dialog_open_script');
  // Same command name and IPC arguments (`{}`); the app handle is injected by Tauri, not sent by the webview.
  expect(signature).toMatch(/pub async fn dialog_open_script\(app: AppHandle\) -> CmdResult<Option<String>>/);
  expect(body).not.toContain('not_implemented');
  expect(body).toMatch(/app\.dialog\(\)\s*\.file\(\)/);
  expect(body).toMatch(/\.add_filter\("Fountain", &\["fountain"\]\)/);
  expect(body).toContain('.blocking_pick_file()');
  // Cancel is `null`; a chosen file is granted, added to the recent list, and returned canonical.
  expect(body).toContain('return Ok(None)');
  expect(body).toMatch(/\.into_path\(\)/);
  expect(body).toMatch(/fileio::grant_script\([a-z_]+\)\.map\(Some\)/);
});

test('US-010-AC5: dialog_save_script shows the system save dialog, whose replace confirmation is the only one, and grants the chosen path natively', () => {
  const { signature, body } = command('dialog_save_script');
  expect(signature).toMatch(/pub async fn dialog_save_script\(app: AppHandle, suggested_name: String\) -> CmdResult<Option<String>>/);
  expect(body).not.toContain('not_implemented');
  expect(body).toMatch(/app\.dialog\(\)\s*\.file\(\)/);
  expect(body).toMatch(/\.set_file_name\(suggested_name\)/);
  expect(body).toMatch(/\.add_filter\("Fountain", &\["fountain"\]\)/);
  expect(body).toContain('.blocking_save_file()');
  expect(body).toContain('return Ok(None)');
  expect(body).toMatch(/\.into_path\(\)/);
  expect(body).toMatch(/fileio::grant_script\([a-z_]+\)\.map\(Some\)/);
  // No prompt of Page One's own: no message or confirm dialog anywhere in the commands.
  expect(src).not.toMatch(/\.message\(|MessageDialog|blocking_show|\.confirm\(/);
});

test('US-010-AC1: the dialog commands keep their names and stay registered', () => {
  expect(lib).toContain('commands::dialog_open_script,');
  expect(lib).toContain('commands::dialog_save_script,');
});

// The native halves of drop and launch (src-tauri/src/lib.rs). Same proxy as above: the source is read,
// the CI `app` job compiles it, and a person checks drop and launch in the built app (US-011-MC1).
test('US-011-AC1: Open works from drag-and-drop onto the window: lib.rs grants a dropped .fountain file and emits app://file-drop {path}', () => {
  // The window's native drop event is handled natively.
  expect(lib).toMatch(/WindowEvent::DragDrop\(\s*DragDropEvent::Drop\s*\{\s*paths/);
  // Only `.fountain` files; each is granted (and added to recent) before the webview hears of it.
  const drop = lib.slice(lib.indexOf('fn on_drop'));
  expect(drop).toMatch(/extension\(\)[^\n]*"fountain"/);
  expect(drop).toMatch(/fileio::grant_script\(/);
  expect(drop.indexOf('fileio::grant_script(')).toBeLessThan(drop.indexOf('.emit('));
  expect(drop).toMatch(/\.emit\("app:\/\/file-drop", FileDrop \{ path \}\)/);
  expect(lib).toMatch(/struct FileDrop \{\s*path: String,?\s*\}/);
  // A file the operating system hands over while running (macOS "Open With") goes the same way.
  expect(lib).toMatch(/RunEvent::Opened \{ urls \}/);
});

test('US-011-AC1: Open works from a path handed over by the operating system at launch: lib.rs grants the launch-argument script before the webview reads it', () => {
  const run = lib.slice(lib.indexOf('pub fn run()'));
  // The script argument is granted natively and replaced by its canonical path; a refused grant keeps the
  // original path so the webview's open reports the missing file (US-013) instead of the app failing.
  expect(run).toMatch(/grant_launch_script\(&mut parsed\)/);
  expect(run.indexOf('grant_launch_script(&mut parsed)')).toBeLessThan(run.indexOf('.manage(Launch(parsed))'));
  const grant = lib.slice(lib.indexOf('fn grant_launch_script'));
  expect(grant).toMatch(/fileio::grant_script\(/);
  expect(grant).toMatch(/if let Ok\(canonical\)/);
});
