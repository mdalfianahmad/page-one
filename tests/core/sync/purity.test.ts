import { describe, expect, test } from 'vitest';
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { sha256Hex } from '../../../src/core/sync';

const dir = join(__dirname, '../../../src/core/sync');
const sources = readdirSync(dir)
  .filter((f) => f.endsWith('.ts'))
  .map((f) => ({ f, text: readFileSync(join(dir, f), 'utf8').replace(/\/\/.*$/gm, '').replace(/\/\*[\s\S]*?\*\//g, '') }));

describe('sync logic purity', () => {
  test('US-097-AC7: sync code uses no real timers, no Date, no file system, no Tauri', () => {
    expect(sources.length).toBeGreaterThan(0);
    for (const { f, text } of sources) {
      expect(text, f).not.toMatch(/\b(setTimeout|setInterval|Date|performance|requestAnimationFrame)\b/);
      expect(text, f).not.toMatch(/from\s+'(node:|fs|path|@tauri-apps)/);
      const imports = [...text.matchAll(/from\s+'([^']+)'/g)].map((m) => m[1] ?? '');
      for (const i of imports) expect(['./', '../constants', '../../platform/types'].some((p) => i.startsWith(p)), `${f}: ${i}`).toBe(true);
    }
  });

  test('US-097-AC7: timing numbers come from constants, not literals', () => {
    for (const { f, text } of sources) {
      expect(text, f).not.toMatch(/\b(1_?000|5_?000|10_?000|150|50|600_?000|30)\b/);
    }
  });

  test('US-097-AC9: sha256Hex hashes UTF-8 bytes as lower-case hex', async () => {
    for (const t of ['', 'abc', 'INT. CAFÉ — NIGHT\r\n', 'x'.repeat(1000), '日本語 🎬', 'a'.repeat(55), 'a'.repeat(56), 'a'.repeat(64)]) {
      expect(await sha256Hex(t)).toBe(createHash('sha256').update(t, 'utf8').digest('hex'));
    }
  });
});
