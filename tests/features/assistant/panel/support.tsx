// Shared setup for the panel tests: the real App with late-shift.fountain open (M2's support), and the panel.
import { act, cleanup, screen, within } from '@testing-library/react';
import { afterEach } from 'vitest';
import { openAssistantPanel } from '../../../../src/features/assistant';
import { ok, openLate, settle } from '../support';

// Each test renders its own App; unmount it so only one panel is on screen.
afterEach(() => cleanup());

export type App = Awaited<ReturnType<typeof openLate>>;

/** Opens the panel the way the View menu command does. */
export async function showPanel(): Promise<HTMLElement> {
  await act(async () => openAssistantPanel());
  await settle();
  return panel();
}

export const panel = () => screen.getByRole('region', { name: 'AI assistant' });
export const cards = () => within(panel()).queryAllByRole('article');
export const card = (label: string) => within(panel()).getByRole('article', { name: label });

export const scene = async (app: App, n: number) => ok<{ id: string; hash: string; text: string }>(app, 'read_scene', { number: n });
export const beatId = async (app: App, n: number) =>
  (await ok<{ beats: { id: string; number: number }[] }>(app, 'get_script_summary')).beats.find((b) => b.number === n)!.id;
