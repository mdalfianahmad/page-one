// @vitest-environment jsdom
import { expect, test } from 'vitest';
import type { AssistantOutcome } from '../../../src/platform/types';
import { call, LATE, ok, openLate } from './support';

const PATH = '/Users/qzwriter/Drafts-7k/late-shift.fountain';

test('US-101-AC9: no read or suggest result holds the script path, its folder, or its file name', async () => {
  const app = await openLate({ path: PATH });
  const results: AssistantOutcome[] = [];
  const run = async (...a: Parameters<typeof call> extends [unknown, ...infer R] ? R : never) => {
    const o = await call(app, ...a);
    results.push(o);
    return o;
  };
  await run('get_script_summary');
  await run('read_script');
  const s1 = (await ok<{ id: string; hash: string }>(app, 'read_scene', { number: 1 }));
  await run('read_scene', { number: 1 });
  await run('read_scene', { sceneId: 'missing' });
  const beatId = (await ok<{ beats: { id: string }[] }>(app, 'get_script_summary')).beats[1]!.id;
  await run('suggest_scene_body', { sceneId: s1.id, baseHash: s1.hash, body: 'Maya waits.\n' });
  await run('suggest_new_scene', { afterSceneId: s1.id, baseHash: s1.hash, heading: 'INT. HALL - NIGHT', body: '' });
  await run('suggest_new_scene', { atBeatId: beatId, heading: 'INT. HALL - NIGHT', body: '' });
  await run('suggest_scene_summary', { sceneId: s1.id, baseHash: s1.hash, summary: 'S.' });
  await run('suggest_beat', { title: 'Because of that', beforeBeatId: beatId });
  await run('suggest_scene_heading', { sceneId: s1.id, baseHash: s1.hash, heading: 'INT. HALL - DAY' });
  await run('suggest_scene_heading', { sceneId: s1.id, baseHash: 'f'.repeat(64), heading: 'INT. HALL - DAY' });
  await run('list_suggestions');
  expect(results.filter((r) => 'ok' in r)).toHaveLength(10);

  const out = JSON.stringify(results);
  const segments = [PATH, '/Users/qzwriter/Drafts-7k', ...PATH.split('/').filter(Boolean), 'late-shift'];
  for (const seg of segments) {
    if (LATE.includes(seg)) continue; // only where the script's own text contains it
    expect([seg, out.includes(seg)]).toEqual([seg, false]);
  }
  // The proof is not vacuous: the results do hold the script's text.
  expect(out).toContain('INT. LAUNDROMAT - NIGHT');
});
