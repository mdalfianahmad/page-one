# Manual checks

Checks only a person can do, on real machines. No coding session closes these, and the coverage script does not count them. Fill in a row when you do the check. "When" is stated in each check.

Record the machine and its operating system version in "Result", for example `pass, MacBook Pro M-series, macOS 15.2`. A check you could not do is recorded as `not checked` with the reason. Never leave a blank for a release.

| ID | Check | Result | Date | App version |
|---|---|---|---|---|
| `US-001-MC1` | The `.dmg` opens and shows the app and an Applications shortcut. Owner checks on his Mac before each release. | | | |
| `US-001-MC2` | After the documented unblock step, the app launches on the owner's Apple silicon Mac. Owner records the macOS version in the release notes, before each release. | | | |
| `US-001-MC3` | `docs/INSTALL.md` shows the macOS unblock step with screenshots taken on a named macOS version. Owner checks before first public release. | | | |
| `US-001-MC4` | No administrator password is requested during install. Owner checks before first public release. | | | |
| `US-002-MC1` | After "More info" then "Run anyway", installation completes on the owner's Windows machine without administrator rights. Owner records the Windows version in the release notes, before each release. | | | |
| `US-002-MC2` | With WebView2 missing and no internet connection, the installer stops with a message that names WebView2. Owner checks once if a clean Windows machine is available; otherwise recorded as not checked. | | | |
| `US-002-MC3` | Installing does not take `.fountain` files away from another app already set as their default. Owner checks once on Windows and once on macOS. | | | |
| `US-004-MC1` | After an automatic update from dummy version 0.0.1 to 0.0.2, theme, recent files, and snapshots are intact, on the owner's Mac and Windows machine. Owner checks during S1. | | | |
| `US-004-MC2` | After that automatic update, the app launches without a new operating system warning on the owner's Mac and Windows machine. Owner checks during S1 and again before first public release. A platform that fails this uses US-009. | | | |
| `US-005-MC1` | Uninstalling removes the app and leaves every script file untouched. Owner checks once per platform. | | | |
| `US-005-MC2` | No process of the app remains after uninstall. Owner checks once per platform. | | | |
| `US-006-MC1` | If the process is terminated during install, the next launch runs either complete 1.0.0 or complete 1.0.1. Owner checks on both platforms before first public release. | | | |
| `US-006-MC2` | End to end: an installed dummy version 0.0.1 updates itself to 0.0.2 from a real GitHub Release on the owner's Mac and Windows machine. Owner checks during S1. | | | |
| `US-009-MC1` | `docs/INSTALL.md` states which platforms, if any, use the fallback. Owner checks at each release. | | | |
| `US-007-MC1` | After the computer sleeps and wakes with a script open, typing works and autosave still writes. Owner checks on both platforms before each release. | | | |
| `US-011-MC1` | Double-clicking a `.fountain` file opens it in the app when the app is the file type's default. Owner checks once per platform. | | | |
| `US-042-MC1` | Typing at a page boundary in `feature-120.fountain` shows the new page break with no visible lag on the owner's Mac and Windows machine. Owner checks before first public release. | | | |
| `US-063-MC1` | The operating system's own full-screen exit (green button on macOS, F11-style behaviour on Windows) also restores the normal view. Owner checks on both platforms before each release. | | | |
| `US-064-MC1` | With match-system, changing the operating system theme changes the app without a restart. Owner checks on both platforms. | | | |
| `US-073-MC1` | With Claude Code editing the open script, the change appears within 1 second with no click, on the owner's Mac and Windows machine. Owner checks before first public release. | | | |
| `US-080-MC1` | Exporting `feature-120.fountain` takes under 5 seconds and the PDF opens in the system PDF viewer, on the owner's Mac and Windows machine. Owner checks before first public release. | | | |
