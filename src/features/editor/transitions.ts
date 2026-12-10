// The transition tables (PRD → Script editor). Data only: one table per script type.
// Code looks a target up by indexing; nothing decides a transition with a chain of conditions.
import type { ElementType } from '../../core/model';

export type TransitionKey = 'enter' | 'enterEmpty' | 'tab' | 'shiftTab';
export type TransitionRow = Readonly<Record<TransitionKey, ElementType>>;
export type TransitionTable = Readonly<Record<ElementType, TransitionRow>>;
export type ScriptType = 'film';

const film: TransitionTable = {
  scene_heading: { enter: 'action', enterEmpty: 'action', tab: 'action', shiftTab: 'action' },
  action: { enter: 'action', enterEmpty: 'scene_heading', tab: 'character', shiftTab: 'scene_heading' },
  character: { enter: 'dialog', enterEmpty: 'action', tab: 'action', shiftTab: 'action' },
  dialog: { enter: 'character', enterEmpty: 'action', tab: 'parenthetical', shiftTab: 'action' },
  parenthetical: { enter: 'dialog', enterEmpty: 'dialog', tab: 'dialog', shiftTab: 'dialog' },
  transition: { enter: 'scene_heading', enterEmpty: 'action', tab: 'action', shiftTab: 'action' },
  shot: { enter: 'action', enterEmpty: 'action', tab: 'action', shiftTab: 'action' },
  text: { enter: 'text', enterEmpty: 'text', tab: 'action', shiftTab: 'action' },
};

export const TRANSITIONS: Readonly<Record<ScriptType, TransitionTable>> = { film };

/** Display names, in element-bar order. */
export const ELEMENT_LABELS: Readonly<Record<ElementType, string>> = {
  scene_heading: 'Scene Heading',
  action: 'Action',
  character: 'Character',
  dialog: 'Dialog',
  parenthetical: 'Parenthetical',
  transition: 'Transition',
  shot: 'Shot',
  text: 'Text',
};

/** Elements whose text is stored in upper case (US-023). A set, looked up by membership. */
export const UPPER_CASE_ELEMENTS: ReadonlySet<ElementType> = new Set<ElementType>(['scene_heading', 'shot', 'character', 'transition']);
