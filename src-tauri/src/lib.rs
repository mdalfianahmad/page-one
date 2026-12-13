//! The Tauri shell: plugins, launch arguments, the self-test, and the native commands.
//! File access lives in the `fileio` crate (no Tauri dependency); the commands here only adapt it.

mod assistant;
mod commands;

use std::path::PathBuf;
use std::time::Duration;

use serde::Serialize;
use tauri::{AppHandle, DragDropEvent, Emitter, Manager, WindowEvent};

/// Launch arguments parsed once at startup and handed to the webview by `app_launch_args`.
pub struct Launch(pub launch::LaunchArgs);

/// Payload of the `app://file-drop` event (CONTRACTS.md, Events).
#[derive(Clone, Serialize)]
struct FileDrop {
    path: String,
}

/// Grants the launch-argument script for this run (and puts it at the top of the recent list), replacing
/// it with its canonical path. A refused grant (say, a missing file) keeps the argument as given, so the
/// webview's open reports it instead of the app failing to start.
fn grant_launch_script(parsed: &mut launch::LaunchArgs) {
    if let Some(given) = parsed.script_path.as_deref() {
        if let Ok(canonical) = fileio::grant_script(given) {
            parsed.script_path = Some(canonical);
        }
    }
}

/// A file dropped on the window, or handed over by the operating system while running: each `.fountain`
/// file is granted, then announced to the webview as `app://file-drop {path}`. Anything else is ignored.
fn on_drop(app: &AppHandle, paths: &[PathBuf]) {
    for p in paths {
        if p.extension().and_then(|e| e.to_str()).map(|e| e.eq_ignore_ascii_case("fountain")) != Some(true) {
            continue;
        }
        let Some(given) = p.to_str() else { continue };
        if let Ok(path) = fileio::grant_script(given) {
            let _ = app.emit("app://file-drop", FileDrop { path });
        }
    }
}

pub fn run() {
    // `--mcp`: the MCP server for an AI assistant on standard input and output. No window, no plugin,
    // no file grant; decided before anything else starts.
    let raw: Vec<String> = std::env::args_os().map(|a| a.to_string_lossy().into_owned()).collect();
    if mcpbridge::is_mcp_invocation(&raw) {
        std::process::exit(mcpbridge::run_main(&assistant::app_version()));
    }
    let argv: Vec<String> = std::env::args().collect();
    let mut parsed = match launch::parse_args(&argv) {
        Ok(parsed) => parsed,
        Err(message) => {
            eprintln!("page-one: {message}");
            std::process::exit(2);
        }
    };
    let self_test = parsed.self_test.clone();
    grant_launch_script(&mut parsed);

    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_process::init())
        .plugin(tauri_plugin_updater::Builder::new().build())
        .manage(Launch(parsed))
        .manage(assistant::Assistant::default())
        .setup(move |_app| {
            // A self-test the webview never reports on is a failure, not a hang.
            if let Some(st) = self_test {
                std::thread::spawn(move || {
                    std::thread::sleep(Duration::from_secs(launch::SELF_TEST_TIMEOUT_SECS));
                    let code = launch::finish_timed_out(&st.result_path, launch::SELF_TEST_TIMEOUT_SECS).unwrap_or(1);
                    std::process::exit(if code == 0 { 1 } else { code });
                });
            }
            Ok(())
        })
        .on_window_event(|window, event| {
            if let WindowEvent::DragDrop(DragDropEvent::Drop { paths, .. }) = event {
                on_drop(window.app_handle(), paths);
            }
        })
        .invoke_handler(tauri::generate_handler![
            commands::fileio_read,
            commands::fileio_stat,
            commands::fileio_write_atomic,
            commands::fileio_watch,
            commands::fileio_unwatch,
            commands::fileio_grant_recent,
            commands::fileio_recent_list,
            commands::fileio_recent_remove,
            commands::fileio_list_siblings,
            commands::fileio_write_sibling,
            commands::fileio_snapshot_list,
            commands::fileio_snapshot_write,
            commands::fileio_snapshot_remove,
            commands::appdata_read,
            commands::appdata_write,
            commands::appdata_append,
            commands::appdata_size,
            commands::appdata_rename,
            commands::appdata_remove,
            commands::dialog_open_script,
            commands::dialog_save_script,
            commands::dialog_export,
            commands::shell_open_folder,
            commands::shell_open_release_page,
            commands::app_launch_args,
            commands::app_build_info,
            commands::app_relaunch,
            commands::app_exit,
            commands::selftest_finish,
            assistant::assistant_set_enabled,
            assistant::assistant_status,
            assistant::assistant_client_config,
            assistant::assistant_respond,
        ])
        .build(tauri::generate_context!())
        .expect("error while running Page One")
        .run(|app, event| {
            // Quitting stops listening for AI assistants: connections closed, socket file and token removed.
            if let tauri::RunEvent::Exit = &event {
                app.state::<assistant::Assistant>().shutdown();
            }
            // macOS hands a file over by event ("Open With", or a double-click while running), not by argument.
            #[cfg(any(target_os = "macos", target_os = "ios"))]
            if let tauri::RunEvent::Opened { urls } = &event {
                let paths: Vec<PathBuf> = urls.iter().filter_map(|u| u.to_file_path().ok()).collect();
                on_drop(app, &paths);
            }
            let _ = (app, event);
        });
}
