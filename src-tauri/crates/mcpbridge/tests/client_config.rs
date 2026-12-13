//! US-100-AC6: `assistant_client_config` returns the running executable's absolute path and `["--mcp"]`;
//! on Windows the path has no verbatim prefix, in the command and in the two snippets built from it.

use std::path::Path;

use mcpbridge::{client_config, current_client_config};
use serde_json::{json, Value};

fn desktop_command(json_text: &str) -> Value {
    let v: Value = serde_json::from_str(json_text).expect("the Claude Desktop configuration parses as JSON");
    assert_eq!(v["mcpServers"]["page-one"]["args"], json!(["--mcp"]));
    v["mcpServers"]["page-one"]["command"].clone()
}

// @covers US-100-AC6
#[test]
fn us_100_ac6_the_builder_returns_the_given_path_and_the_mcp_argument() {
    let given = if cfg!(windows) { r"C:\Users\A B\AppData\Local\Page One\page-one.exe" } else { "/Applications/Page One.app/Contents/MacOS/page-one" };
    let c = client_config(Path::new(given));
    assert_eq!(c.command, given);
    assert_eq!(c.args, vec!["--mcp".to_string()]);
    assert_eq!(serde_json::to_value(&c).unwrap(), json!({"command": given, "args": ["--mcp"]}));
    assert_eq!(desktop_command(&c.claude_desktop_json()), json!(given));
    assert_eq!(c.claude_code_line(), format!("claude mcp add page-one -- \"{given}\" --mcp"));
}

// @covers US-100-AC6
#[test]
fn us_100_ac6_the_command_is_the_running_executable_absolute_and_canonical() {
    let c = current_client_config().expect("the running executable is known");
    let exe = std::env::current_exe().unwrap().canonicalize().unwrap();
    assert!(Path::new(&c.command).is_absolute(), "{}", c.command);
    assert!(Path::new(&c.command).is_file(), "{}", c.command);
    assert!(!c.command.starts_with(r"\\?\"), "no verbatim prefix: {}", c.command);
    assert_eq!(Path::new(&c.command).canonicalize().unwrap(), exe);
    assert_eq!(c.args, vec!["--mcp".to_string()]);
}

// @covers US-100-AC6
#[cfg(windows)]
#[test]
fn us_100_ac6_windows_verbatim_prefixes_are_removed_in_the_command_and_both_snippets() {
    for (given, plain) in [
        (r"\\?\C:\Users\A B\AppData\Local\Page One\page-one.exe", r"C:\Users\A B\AppData\Local\Page One\page-one.exe"),
        (r"\\?\UNC\server\share\page-one.exe", r"\\server\share\page-one.exe"),
        (r"C:\Program Files\Page One\page-one.exe", r"C:\Program Files\Page One\page-one.exe"),
    ] {
        let c = client_config(Path::new(given));
        assert_eq!(c.command, plain, "{given}");
        assert_eq!(c.args, vec!["--mcp".to_string()]);
        assert_eq!(desktop_command(&c.claude_desktop_json()), json!(plain), "backslashes are escaped so it parses back");
        assert!(c.claude_desktop_json().contains(&plain.replace('\\', "\\\\")));
        assert_eq!(c.claude_code_line(), format!("claude mcp add page-one -- \"{plain}\" --mcp"));
        assert!(!c.claude_desktop_json().contains("?") && !c.claude_code_line().contains("?"));
    }
}
