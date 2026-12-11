//! `app_relaunch` (US-006-AC5): the arguments the app restarts with after "Restart now". The webview
//! passes the open script's path, or nothing; anything else could start the app in another mode
//! (`--self-test <path>` writes a file), so only a script granted this run gets through.
mod common;
use common::*;
use fileio::ErrorKind;

// @covers US-006-AC5
#[test]
fn us_006_ac5_relaunch_passes_the_open_scripts_path_as_its_argument() {
    let d = dir("relaunch");
    let script = d.join("late.fountain");
    std::fs::write(&script, "INT. ROOM - DAY\n").unwrap();
    let granted = fileio::grant_script(&s(&script)).unwrap();

    assert_eq!(fileio::relaunch_args(std::slice::from_ref(&granted)).unwrap(), vec![granted]);
    assert_eq!(fileio::relaunch_args(&[]).unwrap(), Vec::<String>::new());
}

// @covers US-006-AC5
#[test]
fn us_006_ac5_relaunch_refuses_anything_but_one_granted_script() {
    let d = dir("relaunch-refused");
    let script = d.join("late.fountain");
    let other = d.join("other.fountain");
    std::fs::write(&script, "A\n").unwrap();
    std::fs::write(&other, "B\n").unwrap();
    let granted = fileio::grant_script(&s(&script)).unwrap();

    let refused = |args: &[String]| fileio::relaunch_args(args).unwrap_err().kind;
    assert_eq!(refused(&[s(&other)]), ErrorKind::NotGranted);
    assert_eq!(refused(&["--self-test".into(), s(&d.join("out.json"))]), ErrorKind::InvalidName);
    assert_eq!(refused(&["--self-test".into()]), ErrorKind::NotGranted);
    assert_eq!(refused(&[granted.clone(), granted.clone()]), ErrorKind::InvalidName);
    assert_eq!(refused(&["late.fountain".into()]), ErrorKind::NotGranted);
}
