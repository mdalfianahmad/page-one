import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { describe, expect, test } from 'vitest';

// US-096-AC8: scene numbering, lengths, statuses, and counts are computed only in src/core/derive.
// The scan looks for the constructs that compute them. Its patterns are proven against the real derive
// module (each category must be found there), so a copy of any of that logic elsewhere is caught.

const SRC = join(__dirname, '../../../src');
const OWNER = 'core/derive/';
/** Type declarations only (CONTRACTS.md mirror); no computation lives there. */
const TYPES_ONLY = new Set(['core/model/interfaces.ts']);

type Category = 'numbering' | 'length' | 'status' | 'count';

interface Rule {
  category: Category;
  /** Matched per line, after comments are removed. */
  line: RegExp;
  /** Optional: the file must also contain this for the line to count. */
  file?: RegExp;
}

const RULES: Rule[] = [
  // Scene or beat numbers: `number: list.length + 1`, `number: ++n` in a file that tests for headings or beats.
  { category: 'numbering', line: /\bnumber\s*:\s*(\+\+\s*\w+|\w+\s*\+\+|[\w.]+\s*\+\s*1\b)/, file: /type\s*===\s*'scene_heading'|kind\s*===\s*'beat'/ },
  { category: 'numbering', line: /\b(scene|beat)(Number|No|Num|Index)\s*(=|\+\+|\+=)/i },
  // Scene and beat lengths: lines per page scaled to eighths, the minimum of one eighth, and the '/8' display.
  { category: 'length', line: /(\*|\/)\s*(8|EIGHTHS\w*)\b/, file: /LINES_PER_PAGE|linesPerPage/ },
  { category: 'length', line: /Math\.max\(\s*1\s*,\s*Math\.round/ },
  { category: 'length', line: /['"`}]\/8\b/ },
  // Beat statuses assigned or returned.
  { category: 'status', line: /(status\s*[:=]|return\b|\?)[^\n]*['"](no_scenes|in_progress)['"]/ },
  // Counts: the empty-beat sentence, word counting (split on whitespace, drop empties), counting headings.
  { category: 'count', line: /beats have no scenes yet/ },
  { category: 'count', line: /\.split\(\s*\/\\s\+\/\w*\s*\)\s*\.filter\(|\.match\(\s*\/\\S\+\/g\s*\)/ },
  { category: 'count', line: /'scene_heading'[^\n]*\)\s*\.length\b/ },
];

function stripComments(text: string): string {
  return text.replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, ' ')).replace(/(^|[^:'"`\\])\/\/[^\n]*/g, '$1');
}

interface Finding {
  file: string;
  line: number;
  category: Category;
}

function scanSource(files: { file: string; text: string }[]): Finding[] {
  const out: Finding[] = [];
  for (const { file, text } of files) {
    const code = stripComments(text);
    const lines = code.split('\n');
    for (const rule of RULES) {
      if (rule.file && !rule.file.test(code)) continue;
      lines.forEach((l, i) => {
        if (rule.line.test(l)) out.push({ file, line: i + 1, category: rule.category });
      });
    }
  }
  return out;
}

function sourceFiles(dir: string): { file: string; text: string }[] {
  const out: { file: string; text: string }[] = [];
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) out.push(...sourceFiles(full));
    else if (/\.(ts|tsx)$/.test(name)) out.push({ file: relative(SRC, full).split(sep).join('/'), text: readFileSync(full, 'utf8') });
  }
  return out;
}

describe('US-096-AC8 source scan', () => {
  const all = sourceFiles(SRC);

  test('US-096-AC8: no file outside src/core/derive computes scene numbers, lengths, statuses, or counts', () => {
    expect(all.length).toBeGreaterThan(20);
    const elsewhere = all.filter((f) => !f.file.startsWith(OWNER) && !TYPES_ONLY.has(f.file));
    expect(scanSource(elsewhere)).toEqual([]);
  });

  test('US-096-AC8: the scan finds every category in src/core/derive itself, so a copy elsewhere is caught', () => {
    const derive = all.filter((f) => f.file.startsWith(OWNER));
    expect(derive.length).toBeGreaterThan(0);
    const found = new Set(scanSource(derive).map((f) => f.category));
    expect([...found].sort()).toEqual(['count', 'length', 'numbering', 'status']);
  });

  test('US-096-AC8: a duplicate planted outside src/core/derive fails the scan', () => {
    const derive = all.filter((f) => f.file.startsWith(OWNER));
    const planted = derive.map((f) => ({ file: `features/outline/${f.file.slice(OWNER.length)}`, text: f.text }));
    const findings = scanSource([...all.filter((f) => !f.file.startsWith(OWNER) && !TYPES_ONLY.has(f.file)), ...planted]);
    expect(findings.length).toBeGreaterThan(0);
    expect(findings.every((f) => f.file.startsWith('features/outline/'))).toBe(true);
    expect(new Set(findings.map((f) => f.category)).size).toBe(4);
    // Hand-written duplicates, one per category.
    const handWritten: [Category, string][] = [
      ['numbering', "if (b.kind === 'element' && b.type === 'scene_heading') list.push({ number: list.length + 1 });"],
      ['length', 'const eighths = Math.max(1, Math.round((n / LINES_PER_PAGE.letter) * 8));'],
      ['status', "const status = count === 0 ? 'no_scenes' : 'in_progress';"],
      ['count', 'const words = text.split(/\\s+/).filter(Boolean).length;'],
    ];
    for (const [category, text] of handWritten) {
      expect([...new Set(scanSource([{ file: 'views/x.ts', text }]).map((f) => f.category))]).toEqual([category]);
    }
  });
});
