// Shapes of the four registries (PRD: Registries with no shared file).
import type { ComponentType } from 'react';
import type { Platform } from '../platform/types';
import type { Lifecycle } from '../platform/lifecycle';
import type { NoticeStore } from '../ui/notices/store';
import type { SettingsStore } from './settingsStore';

export interface AppContext {
  platform: Platform;
  notices: NoticeStore;
  settings: SettingsStore;
  lifecycle: Lifecycle;
}

export type MenuId = 'file' | 'edit' | 'view' | 'help';

/** `src/commands/<name>.ts` default-exports one CommandDef (or an array of them). */
export interface CommandDef {
  /** Unique, dotted: `help.open-log-folder`. */
  id: string;
  label: string;
  menu?: MenuId;
  /** Sort key inside its menu; lower first. */
  order?: number;
  /** Shortcut in `Mod+Shift+K` form; Mod is Cmd on macOS, Ctrl on Windows. */
  shortcut?: string;
  enabled?(ctx: AppContext): boolean;
  run(ctx: AppContext): void | Promise<void>;
}

export type Json = null | boolean | number | string | Json[] | { [key: string]: Json };

/** `src/settings/<name>.ts` default-exports one SettingDef (or an array of them). */
export interface SettingDef<T extends Json = Json> {
  key: string;
  label: string;
  default: T;
  validate(value: unknown): value is T;
  /** Group on the settings screen. */
  section?: string;
}

/** `src/views/<id>/index.tsx` default-exports one ViewDef. */
export interface ViewDef {
  id: string;
  label: string;
  /** Position in the view switcher; lower first. */
  order: number;
  /** Shown in the top-bar switcher. */
  inSwitcher: boolean;
  Component: ComponentType<{ ctx: AppContext }>;
}

/**
 * `src/startup/<name>.ts` default-exports one StartupDef (or an array of them). `boot()` calls every
 * `start` once, after settings load, in file-name order. A returned function is the feature's stop.
 * A failing start is logged and does not stop the others.
 */
export interface StartupDef {
  name: string;
  start(ctx: AppContext): void | (() => void) | Promise<void | (() => void)>;
}

export interface SelfTestContext {
  platform: Platform;
  /** True with `--self-test-fail`: the built-in `force-fail` check fails on purpose. */
  forceFail: boolean;
}

/** `src/selftest/checks/<name>.ts` default-exports one CheckDef. A check fails by throwing; a returned string is its detail. */
export interface CheckDef {
  name: string;
  run(ctx: SelfTestContext): void | string | Promise<void | string>;
}

export interface RegisteredCheck extends CheckDef {
  /** File name inside src/selftest/checks. */
  file: string;
}
