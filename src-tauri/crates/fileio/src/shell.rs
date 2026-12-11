//! The bodies of `shell_open_folder`, `shell_open_release_page`, the export dialog's rules, and the
//! relaunch arguments (CONTRACTS.md section 5). Here rather than in the app crate so `cargo test -p fileio`
//! (CI's native job) runs their tests; `src-tauri/src/commands.rs` only adapts them.

use crate::folders::current_platform;
use crate::{access, snapshots, state, AppDataArea, ErrorKind, FileError, Platform, Result};
use std::path::{Path, PathBuf};

fn invalid(message: &str) -> FileError {
    FileError::new(ErrorKind::InvalidName, message, None)
}

/// What the system opener is asked to show.
#[derive(Debug, Clone, Copy)]
pub enum OpenTarget<'a> {
    /// An absolute folder path, shown in the file manager.
    Folder(&'a str),
    /// A URL already checked by its caller (`release_page_url`), opened in the default browser.
    Url(&'a str),
}

/// One opener process: `program` with a single argument. `raw` means the argument is already quoted
/// for the Windows command line and must be passed verbatim (`CommandExt::raw_arg`), not re-quoted.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Opener {
    pub program: &'static str,
    pub arg: String,
    pub raw: bool,
}

/// The opener command line for `platform`. On Windows, `explorer.exe` does not parse its command line
/// the usual way: an unquoted argument is split at commas (`explorer C:\a,b` opens `C:\a`). Std's
/// quoting only quotes arguments with spaces or tabs, so a folder is always passed raw in double quotes.
/// A Windows path cannot contain `"`, so a folder that does (or a control character, or a relative
/// path) is refused rather than escaped.
pub fn opener_command(platform: Platform, target: OpenTarget<'_>) -> Result<Opener> {
    let program = match platform {
        Platform::MacOs => "open",
        Platform::Linux => "xdg-open",
        Platform::Windows => "explorer.exe",
    };
    let folder = match target {
        OpenTarget::Url(url) => return Ok(Opener { program, arg: url.to_string(), raw: false }),
        OpenTarget::Folder(folder) => folder,
    };
    if folder.is_empty() || folder.chars().any(char::is_control) {
        return Err(invalid("not a folder"));
    }
    if !matches!(platform, Platform::Windows) {
        return Ok(Opener { program, arg: folder.to_string(), raw: false });
    }
    let b = folder.as_bytes();
    let absolute = folder.starts_with(r"\\") || (b.get(1) == Some(&b':') && matches!(b.get(2), Some(b'\\' | b'/')));
    if !absolute || folder.contains('"') {
        return Err(invalid("not a folder"));
    }
    Ok(Opener { program, arg: format!("\"{folder}\""), raw: true })
}

fn spawn(opener: Opener, shown: Option<&str>) -> Result<()> {
    let mut cmd = std::process::Command::new(opener.program);
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        if opener.raw {
            cmd.raw_arg(&opener.arg);
        } else {
            cmd.arg(&opener.arg);
        }
    }
    #[cfg(not(windows))]
    cmd.arg(&opener.arg);
    // Spawned, not awaited (commands may run on the main thread); a thread reaps it.
    let mut child = cmd.spawn().map_err(|e| FileError::new(ErrorKind::Io, e.to_string(), shown))?;
    std::thread::spawn(move || {
        let _ = child.wait();
    });
    Ok(())
}

/// The folder for a `FolderTarget` (CONTRACTS.md section 4), resolved natively: `log` and `settings` are
/// the app folders; `script` and `snapshots` (US-076-AC4, named as in US-076-AC7) only for a script
/// granted this run (US-079). `None` stands for a missing or non-string field.
fn folder(area: Option<&str>, script_path: Option<&str>) -> Result<PathBuf> {
    let not_target = || invalid("not a folder target");
    let script = || -> Result<PathBuf> { access::script(script_path.ok_or_else(not_target)?) };
    match area.ok_or_else(not_target)? {
        "log" => state::area_dir(AppDataArea::Log),
        "settings" => state::area_dir(AppDataArea::Settings),
        "snapshots" => snapshots::folder(&script()?),
        "script" => script()?.parent().map(Path::to_path_buf).ok_or_else(not_target),
        _ => Err(not_target()),
    }
}

/// `shell_open_folder`: resolves the target, creates the folder if missing, then shows it in the system
/// file manager. Anything refused opens and creates nothing.
pub fn open_folder(area: Option<&str>, script_path: Option<&str>) -> Result<()> {
    let dir = folder(area, script_path)?;
    let shown = access::display(&dir);
    std::fs::create_dir_all(&dir).map_err(|e| FileError::new(ErrorKind::Io, e.to_string(), Some(&shown)))?;
    let opener = opener_command(current_platform(), OpenTarget::Folder(&shown))?;
    spawn(opener, Some(&shown))
}

/// The release page for `version` (US-009-AC2). `version` must be a plain version (`1.2.3`, optionally
/// `-rc.1`), so nothing else can reach the URL or the opener's command line.
pub fn release_page_url(version: &str) -> Result<String> {
    let (core, pre) = match version.split_once('-') {
        Some((c, p)) => (c, Some(p)),
        None => (version, None),
    };
    let numeric = |s: &str| !s.is_empty() && s.bytes().all(|b| b.is_ascii_digit());
    let ident = |s: &str| !s.is_empty() && s.bytes().all(|b| b.is_ascii_alphanumeric() || b == b'-');
    let core_ok = core.split('.').count() == 3 && core.split('.').all(numeric);
    if !core_ok || !pre.is_none_or(|p| p.split('.').all(ident)) {
        return Err(invalid("not a version"));
    }
    Ok(format!("https://github.com/mdalfianahmad/page-one/releases/tag/v{version}"))
}

/// `shell_open_release_page`: opens only the release page for `version` in the default browser.
pub fn open_release_page(version: &str) -> Result<()> {
    let url = release_page_url(version)?;
    spawn(opener_command(current_platform(), OpenTarget::Url(&url))?, None)
}

/// Where the export dialog starts (US-080-AC1): the script's folder and `<script stem>.<ext>`. Only `pdf`
/// and `txt` are exports.
pub fn export_start(script_path: &str, ext: &str) -> Result<(PathBuf, String)> {
    if ext != "pdf" && ext != "txt" {
        return Err(invalid("not an export file type"));
    }
    let p = Path::new(script_path);
    let (Some(dir), Some(stem)) = (p.parent(), p.file_stem()) else {
        return Err(FileError::new(ErrorKind::InvalidName, "not a script path", Some(script_path)));
    };
    Ok((dir.to_path_buf(), format!("{}.{ext}", stem.to_string_lossy())))
}

/// The arguments `app_relaunch` restarts with (US-006-AC5): none, or the one script granted this run
/// (canonical). Anything else (a flag such as `--self-test`, another path) is refused.
pub fn relaunch_args(args: &[String]) -> Result<Vec<String>> {
    match args {
        [] => Ok(Vec::new()),
        [path] => Ok(vec![access::display(&access::script(path)?)]),
        _ => Err(invalid("relaunch takes at most the open script")),
    }
}
