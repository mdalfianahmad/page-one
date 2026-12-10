// The four registries are collected from their folders at build time. Adding a file adds an entry;
// nothing here lists features.
import type { CheckDef, CommandDef, RegisteredCheck, SettingDef, StartupDef, ViewDef } from './types';

type Mod<T> = Record<string, { default: T | T[] }>;

const commandFiles = import.meta.glob('../commands/*.ts', { eager: true }) as Mod<CommandDef>;
const settingFiles = import.meta.glob('../settings/*.ts', { eager: true }) as Mod<SettingDef>;
const viewFiles = import.meta.glob('../views/*/index.tsx', { eager: true }) as Mod<ViewDef>;
const startupFiles = import.meta.glob('../startup/*.ts', { eager: true }) as Mod<StartupDef>;
const checkFiles = import.meta.glob('../selftest/checks/*.ts', { eager: true }) as Mod<CheckDef>;

const flat = <T>(files: Mod<T>): T[] =>
  Object.keys(files)
    .sort()
    .flatMap((k) => ([] as T[]).concat(files[k]!.default));

function unique<T>(items: T[], key: (t: T) => string, what: string): T[] {
  const seen = new Set<string>();
  for (const item of items) {
    const k = key(item);
    if (seen.has(k)) throw new Error(`Duplicate ${what}: ${k}`);
    seen.add(k);
  }
  return items;
}

export const commands = (): CommandDef[] => unique(flat(commandFiles), (c) => c.id, 'command id');
export const settings = (): SettingDef[] => unique(flat(settingFiles), (s) => s.key, 'setting key');
export const views = (): ViewDef[] => unique(flat(viewFiles), (v) => v.id, 'view id').sort((a, b) => a.order - b.order);
export const startups = (): StartupDef[] => unique(flat(startupFiles), (s) => s.name, 'startup name');
export const checks = (): RegisteredCheck[] =>
  unique(
    Object.keys(checkFiles)
      .sort()
      .map((k) => ({ ...(checkFiles[k]!.default as CheckDef), file: k.slice(k.lastIndexOf('/') + 1) })),
    (c) => c.name,
    'check name',
  );
