// @vitest-environment jsdom
import { act } from '@testing-library/react';
import { expect, test } from 'vitest';
import { suggestionsFor } from '../../../src/features/assistant';
import { fixtureSentences } from '../../support/fixtures';
import { call, editor, logText, ok, openLate, settle } from './support';

const NOTE = 'Tighter opening, the dryer gag lands harder this way';
const FIXTURE_SENTENCE = 'Rows of machines hum.';
const NEW_TEXT = 'Maya stacks the forty versions into one neat brick of paper.';

test('US-107-AC1: the log records access, calls, and suggestion actions with no script text, suggestion text, or note', async () => {
  const app = await openLate({ enabled: false });
  const store = suggestionsFor(app.ctx);
  await act(async () => app.ctx.settings.set('assistant.enabled', true));
  await settle();

  await ok(app, 'read_script');
  const s1 = await ok<{ id: string; hash: string }>(app, 'read_scene', { number: 1 });
  const s2 = await ok<{ id: string; hash: string }>(app, 'read_scene', { number: 2 });
  const body = await ok<{ suggestionId: string }>(app, 'suggest_scene_body', {
    sceneId: s1.id, baseHash: s1.hash, body: `${FIXTURE_SENTENCE} ${NEW_TEXT}\n`, note: NOTE,
  });
  const summary = await ok<{ suggestionId: string }>(app, 'suggest_scene_summary', { sceneId: s2.id, baseHash: s2.hash, summary: NEW_TEXT, note: NOTE });
  const heading = await ok<{ suggestionId: string }>(app, 'suggest_scene_heading', { sceneId: s1.id, baseHash: s1.hash, heading: 'INT. SECRET HEADING PLACE - DAY' });
  expect('error' in (await call(app, 'suggest_scene_heading', { sceneId: s1.id, baseHash: 'f'.repeat(64), heading: 'INT. X - DAY' }))).toBe(true);
  await act(async () => void store.accept(body.suggestionId)); // accepted
  await act(async () => void store.accept(heading.suggestionId)); // scene 1 changed: skipped as stale
  await act(async () => store.reject(summary.suggestionId)); // rejected
  expect(editor().model().blocks.some((b) => b.kind === 'element' && b.spans.some((s) => s.text.includes(NEW_TEXT)))).toBe(true);

  await act(async () => app.ctx.settings.set('assistant.enabled', false));
  await settle();
  app.platform.assistant.failNextEnable('in_use', 'Another Page One is already listening');
  await act(async () => app.ctx.settings.set('assistant.enabled', true));
  await settle();

  const log = await logText(app);
  const lines = log.split('\n').filter((l) => / (assistant_access|assistant_call|suggestion) /.test(l)).map((l) => l.slice(l.indexOf(' ') + 1));
  expect(lines).toEqual([
    'assistant_access result=started',
    'assistant_call tool=read_script result=ok',
    'assistant_call tool=read_scene result=ok',
    'assistant_call tool=read_scene result=ok',
    'suggestion action=created kind=scene_body',
    'assistant_call tool=suggest_scene_body result=ok',
    'suggestion action=created kind=scene_summary',
    'assistant_call tool=suggest_scene_summary result=ok',
    'suggestion action=created kind=scene_heading',
    'assistant_call tool=suggest_scene_heading result=ok',
    'assistant_call tool=suggest_scene_heading result=stale_base',
    'suggestion action=accepted kind=scene_body',
    'suggestion action=stale kind=scene_heading',
    'suggestion action=rejected kind=scene_summary',
    'assistant_access result=stopped',
    'assistant_access result=failed error="in_use: Another Page One is already listening"',
  ]);
  // No sentence from the fixture, no suggestion text, no note.
  const sentences = fixtureSentences('late-shift.fountain');
  expect(sentences.length).toBeGreaterThan(20);
  for (const s of [...sentences, FIXTURE_SENTENCE, NEW_TEXT, NOTE, 'SECRET HEADING']) expect([s, log.includes(s)]).toEqual([s, false]);
});
