import type { CommandDef, MenuId } from './types';

export interface Menu {
  id: MenuId;
  label: string;
  items: { label: string; shortcut?: string; command: CommandDef }[];
}

const MENUS: { id: MenuId; label: string }[] = [
  { id: 'file', label: 'File' },
  { id: 'edit', label: 'Edit' },
  { id: 'view', label: 'View' },
  { id: 'help', label: 'Help' },
];

/** Menus built from the command registry. Empty menus are left out. */
export function buildMenus(cmds: CommandDef[]): Menu[] {
  return MENUS.map((m) => ({
    ...m,
    items: cmds
      .filter((c) => c.menu === m.id)
      .sort((a, b) => (a.order ?? 0) - (b.order ?? 0) || a.label.localeCompare(b.label))
      .map((c) => ({ label: c.label, ...(c.shortcut ? { shortcut: c.shortcut } : {}), command: c })),
  })).filter((m) => m.items.length > 0);
}
