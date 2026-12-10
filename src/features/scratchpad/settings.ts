// The scratchpad panel's state (US-061-AC2): collapsed or not, and its height in pixels.
export const SCRATCHPAD_PANEL_SETTING = 'scratchpad.panel';
export const PANEL_MIN = 80;
export const PANEL_MAX = 480;
export const PANEL_STEP = 16;

export type PanelState = {
  collapsed: boolean;
  height: number;
};

export const PANEL_DEFAULT: PanelState = { collapsed: false, height: 160 };

export const clampHeight = (h: number) => Math.min(PANEL_MAX, Math.max(PANEL_MIN, Math.round(h)));

export function isPanelState(v: unknown): v is PanelState {
  if (typeof v !== 'object' || v === null || Array.isArray(v)) return false;
  const o = v as Record<string, unknown>;
  return Object.keys(o).length === 2 && typeof o.collapsed === 'boolean' && typeof o.height === 'number' && o.height === clampHeight(o.height);
}
