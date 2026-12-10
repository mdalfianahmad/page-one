//! The Tauri shell: plugins, launch arguments, the self-test, and the native commands.
//! File access lives in the `fileio` crate (no Tauri dependency); the commands here only adapt it.

mod commands;

use std::time::Duration;

/// Launch arguments parsed once at startup and handed to the webview by `app_launch_args`.
pub struct Launch(pub launch::LaunchArgs);

pub fn run() {
    let argv: Vec<String> = std::env::args().collect();
    let parsed = match launch::parse_args(&argv) {
        Ok(parsed) => parsed,
        Err(message) => {
            eprintln!("page-one: {message}");
            std::process::exit(2);
        }
    };
    let self_test = parsed.self_test.clone();

    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_process::init())
        .plugin(tauri_plugin_updater::Builder::new().build())
        .manage(Launch(parsed))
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
            commands::shell_open_folder,
            commands::shell_open_release_page,
            commands::app_launch_args,
            commands::app_build_info,
            commands::app_relaunch,
            commands::app_exit,
            commands::selftest_finish,
        ])
        .run(tauri::generate_context!())
        .expect("error while running Page One");
}
