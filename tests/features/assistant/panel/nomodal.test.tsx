// @vitest-environment jsdom
// US-107-AC3: the panel and its notices add no modal surface, and accepting or rejecting asks no confirmation.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { act, within } from '@testing-library/react';
import { describe, expect, test, vi } from 'vitest';
import { suggestionsFor } from '../../../../src/features/assistant';
import { ok, openLate, settle } from '../support';
import { cards, panel, showPanel } from './support';

const ROOT = resolve(__dirname, '../../../..');
const walk = (d: string): string[] => readdirSync(d).flatMap((n) => (statSync(join(d, n)).isDirectory() ? walk(join(d, n)) : [join(d, n)]));
// The files M3 adds (the existing US-094-AC4 scan covers all of src/ as well).
const NEW = [...walk(join(ROOT, 'src/features/assistant/panel')), join(ROOT, 'src/commands/assistant.ts'), join(ROOT, 'src/selftest/checks/clipboard.ts')];

describe('US-107-AC3 no modal', () => {
  test('US-107-AC3: no <dialog>, role="dialog", aria-modal, alert, confirm, prompt, or markup injection in the panel files', () => {
    const modal = /<dialog\b|\.showModal\s*\(|aria-modal|role=["']dialog["']|role=["']alertdialog["']|\b(?:window\.)?(?:alert|confirm|prompt)\s*\(/;
    const markup = /dangerouslySetInnerHTML|innerHTML|outerHTML|insertAdjacentHTML/;
    const code = NEW.filter((f) => /\.(ts|tsx)$/.test(f));
    expect(code.map((f) => relative(ROOT, f)).sort()).toEqual(
      expect.arrayContaining(['src/commands/assistant.ts', 'src/features/assistant/panel/AssistantPanel.tsx', 'src/features/assistant/panel/Suggestions.tsx']),
    );
    expect(code.filter((f) => modal.test(readFileSync(f, 'utf8'))).map((f) => relative(ROOT, f))).toEqual([]);
    expect(code.filter((f) => markup.test(readFileSync(f, 'utf8'))).map((f) => relative(ROOT, f))).toEqual([]);
  });

  test('US-107-AC3: Accept, Reject, and Accept all act at once with no confirmation and no modal element', async () => {
    const asks = [vi.spyOn(window, 'confirm'), vi.spyOn(window, 'alert'), vi.spyOn(window, 'prompt')];
    const app = await openLate();
    await ok(app, 'suggest_beat', { title: 'Because of that' });
    await ok(app, 'suggest_beat', { title: 'Until finally' });
    await ok(app, 'suggest_beat', { title: 'And ever after' });
    await showPanel();
    await act(async () => within(cards()[0]!).getByRole('button', { name: 'Accept' }).click());
    await settle();
    expect(suggestionsFor(app.ctx).items()).toHaveLength(2);
    await act(async () => within(cards()[0]!).getByRole('button', { name: 'Reject' }).click());
    await settle();
    expect(suggestionsFor(app.ctx).items()).toHaveLength(1);
    await act(async () => within(panel()).getByRole('button', { name: 'Accept all' }).click());
    await settle();
    expect(suggestionsFor(app.ctx).items()).toHaveLength(0);
    for (const a of asks) expect(a).not.toHaveBeenCalled();
    expect(document.querySelector('dialog, [aria-modal], [role="dialog"], [role="alertdialog"]')).toBeNull();
  });
});
