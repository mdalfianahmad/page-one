// The keyboard shortcut list (US-092-AC3). Built from the commands registry, never typed by hand:
// a command that declares `shortcut` appears here, written the way the platform writes it.
import type { CommandDef, MenuId } from '../../app/types';
import type { OsName } from '../../platform/types';

export interface ShortcutRow {
  label: string;
  keys: string;
  menu: MenuId | null;
}

// macOS writes modifiers as symbols in Apple's order (Control, Option, Shift, Command), no separators.
const MAC_ORDER = ['Ctrl', 'Alt', 'Shift', 'Mod'] as const;
const MAC_SYMBOL: Record<string, string> = { Ctrl: '⌃', Alt: '⌥', Shift: '⇧', Mod: '⌘' };
// Windows (and Linux, used only in development) writes names joined by "+", Ctrl first.
const PC_ORDER = ['Mod', 'Ctrl', 'Alt', 'Shift'] as const;
const PC_NAME: Record<string, string> = { Mod: 'Ctrl', Ctrl: 'Ctrl', Alt: 'Alt', Shift: 'Shift' };

const KEY_NAME: Record<string, string> = { Escape: 'Esc' };

/**
 * `Mod+Shift+F` → `⇧⌘F` on macOS, `Ctrl+Shift+F` on Windows. Mod is Cmd on macOS, Ctrl elsewhere.
 * Keys pressed one after the other are separated by a space: `Escape Tab` → `Esc then Tab`.
 */
export function formatShortcut(shortcut: string, os: OsName): string {
  return shortcut.split(' ').map((chord) => formatChord(chord, os)).join(' then ');
}

function formatChord(chord: string, os: OsName): string {
  const parts = chord.split('+');
  const last = parts[parts.length - 1]!;
  const key = KEY_NAME[last] ?? last;
  const mods = new Set(parts.slice(0, -1));
  if (os === 'macos') return MAC_ORDER.filter((m) => mods.has(m)).map((m) => MAC_SYMBOL[m]).join('') + key;
  const names = PC_ORDER.filter((m) => mods.has(m)).map((m) => PC_NAME[m]!);
  return [...new Set(names), key].join('+');
}

/** Every command with a shortcut, in registry order. */
export function shortcutList(cmds: CommandDef[], os: OsName): ShortcutRow[] {
  return cmds
    .filter((c) => c.shortcut)
    .map((c) => ({ label: c.label, keys: formatShortcut(c.shortcut!, os), menu: c.menu ?? null }));
}
