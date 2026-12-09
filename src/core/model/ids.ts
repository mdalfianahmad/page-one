import type { BlockId } from './types';

let counter = 0;

/** A block id unique within this session. Never written to the file. */
export function newId(): BlockId {
  counter += 1;
  return `b${counter}`;
}
