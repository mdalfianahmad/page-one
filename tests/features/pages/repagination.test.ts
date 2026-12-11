import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { read } from '../../../src/core/fountain';
import { layout } from '../../../src/core/layout';
import { isEncodingError, plainText, type Doc } from '../../../src/core/model';
import { createEditorState, toModel } from '../../../src/features/editor';
import { createPagination } from '../../../src/features/pages';

// US-042: page breaks while typing. Runs in Node (no DOM): the repagination the editor runs after an edit.

const feature = (): Doc => {
  const d = read(readFileSync(new URL('../../../fixtures/feature-120.fountain', import.meta.url)));
  if (isEncodingError(d)) throw new Error(d.message);
  return d;
};

/** Position just inside the end of the top-level node at `index`. */
function endOf(state: ReturnType<typeof createEditorState>, index: number): number {
  let pos = 0;
  for (let i = 0; i < index; i++) pos += state.doc.child(i).nodeSize;
  return pos + state.doc.child(index).nodeSize - 1;
}

/** Index of a top-level element with text whose lines are all on page 1, after the first few blocks. */
function blockOnPageOne(state: ReturnType<typeof createEditorState>, page1Ids: Set<string>, after: number): number {
  for (let i = after; i < state.doc.childCount; i++) {
    const n = state.doc.child(i);
    if (n.type.name === 'element' && n.textContent.length > 0 && page1Ids.has(n.attrs.id as string)) return i;
  }
  throw new Error('no block on page 1');
}

test('US-042-AC1: after a one-line edit on page 1 of feature-120.fountain, repagination completes in under 100 ms in Node', () => {
  const d = feature();
  let state = createEditorState(d);
  const pagination = createPagination();
  const first = pagination.for(state.doc, 'letter');
  expect(first.result.pages.length).toBe(120);
  const page1 = new Set(first.result.pages[0]!.lines.map((l) => l.blockId).filter((id): id is string => !!id));

  // Warm the code paths once with an edit further down page 1, as a writer's earlier keystrokes would.
  const warmAt = blockOnPageOne(state, page1, 1);
  state = state.apply(state.tr.insertText(' x', endOf(state, warmAt)));
  pagination.for(state.doc, 'letter');

  const at = blockOnPageOne(state, page1, 2);
  state = state.apply(state.tr.insertText(' and the lights hum overhead', endOf(state, at)));
  // A performance budget needs a real elapsed time; nothing else in this file reads a clock.
  // eslint-disable-next-line no-restricted-syntax -- US-042-AC1 is a time budget measured in Node
  const start = performance.now();
  const next = pagination.for(state.doc, 'letter');
  // eslint-disable-next-line no-restricted-syntax -- see above
  const elapsed = performance.now() - start;

  expect(elapsed).toBeLessThan(100);
  // The incremental path ran from the edited block, and its result is the full layout of the edited script.
  const model = toModel(state.doc, d);
  const edited = model.blocks.findIndex((b) => b.kind === 'element' && plainText(b).toLowerCase().endsWith('the lights hum overhead'));
  expect(edited).toBeGreaterThan(0);
  expect(pagination.lastFrom).toBe(edited);
  expect(JSON.stringify(next.result)).toBe(JSON.stringify(layout(model, { paper: 'letter' })));
});
