import { describe, expect, test } from 'vitest';
import { recoveryFileName } from '../../../src/core/sync';

describe('recovery file name', () => {
  test('US-097-AC12: lowest n from 1 that does not exist in the folder', () => {
    expect(recoveryFileName('Late Shift.fountain', [])).toBe('Late Shift.recovered-1.fountain');
    expect(recoveryFileName('Late Shift.fountain', ['Late Shift.fountain', 'Late Shift.recovered-1.fountain'])).toBe(
      'Late Shift.recovered-2.fountain',
    );
    expect(
      recoveryFileName('Late Shift.fountain', ['Late Shift.recovered-1.fountain', 'Late Shift.recovered-3.fountain']),
    ).toBe('Late Shift.recovered-2.fountain');
  });

  test('US-097-AC12: other scripts and other files do not count; names compare without case', () => {
    expect(recoveryFileName('a.fountain', ['b.recovered-1.fountain', 'a.recovered-1.txt'])).toBe('a.recovered-1.fountain');
    expect(recoveryFileName('a.fountain', ['A.RECOVERED-1.FOUNTAIN'])).toBe('a.recovered-2.fountain');
  });

  test('US-097-AC12: the script name keeps inner dots; a name without extension is used whole', () => {
    expect(recoveryFileName('ep.01.draft.fountain', [])).toBe('ep.01.draft.recovered-1.fountain');
    expect(recoveryFileName('script', [])).toBe('script.recovered-1.fountain');
  });
});
