import { createHash } from 'node:crypto';
import {
  act,
  action,
  beat,
  doc,
  heading,
  shot,
  speech,
  textElement,
  transition,
} from '../../../src/core/model';
import type { Doc, LayoutPage, Paper } from '../../../src/core/model';
import { words } from './helpers';

/** SHA-256 hex of the JSON of `pages` with `blockId` removed from every line (PRD: Page layout). */
export function goldenHash(pages: LayoutPage[]): string {
  const stripped = pages.map((p) => ({
    number: p.number,
    lines: p.lines.map(({ blockId: _drop, ...rest }) => rest),
  }));
  return createHash('sha256').update(JSON.stringify(stripped), 'utf8').digest('hex');
}

/** A seeded, builder-made screenplay: scenes of action and speeches of varied length. */
export function seededScript(scenes: number, seed: number): Doc {
  let s = seed >>> 0;
  const rnd = (n: number): number => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s % n;
  };
  const names = ['MAYA', 'JO', 'DETECTIVE RUIZ', 'THE OWNER (V.O.)'];
  const blocks = [];
  for (let i = 0; i < scenes; i += 1) {
    if (i % 10 === 0) blocks.push(act(`ACT ${i / 10 + 1}`));
    if (i % 4 === 0) blocks.push(beat(`Beat ${i}`));
    blocks.push(heading(`${i % 2 ? 'EXT.' : 'INT.'} PLACE ${i + 1} - ${i % 3 ? 'DAY' : 'NIGHT'}`));
    const parts = 2 + rnd(5);
    for (let j = 0; j < parts; j += 1) {
      const r = rnd(10);
      if (r < 4) blocks.push(action(words(20 + rnd(300), rnd(11))));
      else if (r < 8) {
        const lines: string[] = [];
        if (rnd(3) === 0) lines.push('(under her breath)');
        lines.push(words(8 + rnd(260), rnd(11)));
        if (rnd(4) === 0) lines.push('(beat)', words(10 + rnd(80), rnd(11)));
        blocks.push(...speech(names[rnd(names.length)]!, ...lines));
      } else if (r < 9) blocks.push(shot(`CLOSE ON ${words(10 + rnd(20), rnd(11)).toUpperCase()}`));
      else blocks.push(textElement(words(10 + rnd(50), rnd(11))));
    }
    if (rnd(5) === 0) blocks.push(transition('CUT TO:'));
  }
  return doc(...blocks);
}

export interface GoldenCase {
  name: string;
  paper: Paper;
  doc: Doc;
}

export function goldenCases(): GoldenCase[] {
  return [
    { name: 'builder-short-letter', paper: 'letter', doc: seededScript(12, 7) },
    { name: 'builder-short-a4', paper: 'a4', doc: seededScript(12, 7) },
    { name: 'builder-long-letter', paper: 'letter', doc: seededScript(60, 42) },
  ];
}
