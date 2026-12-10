// The six title page fields (US-060) and the Fountain keys they are saved under (PRD: Fountain file
// format). Unknown keys in a file are kept as they are.
import type { TitleField } from '../../core/model';

export interface FieldDef {
  key: string;
  label: string;
  multiline?: boolean;
}

export const FIELDS: readonly FieldDef[] = [
  { key: 'Title', label: 'Title' },
  { key: 'Credit', label: 'Byline' },
  { key: 'Author', label: 'Author' },
  { key: 'Source', label: 'Based on' },
  { key: 'Copyright', label: 'Copyright' },
  { key: 'Contact', label: 'Contact', multiline: true },
];

const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

export const valueOf = (page: readonly TitleField[], key: string): string => page.find((f) => same(f.key, key))?.value ?? '';

/**
 * The title page with `key` set to `value`. An empty value removes the key (US-060-AC4); a new key goes
 * after the fields that come before it in the form's order, so the file keeps the usual order.
 */
export function withField(page: readonly TitleField[], key: string, value: string): TitleField[] {
  const at = page.findIndex((f) => same(f.key, key));
  if (value === '') return page.filter((_, i) => i !== at);
  if (at >= 0) return page.map((f, i) => (i === at ? { key: f.key, value } : f));
  const earlier = FIELDS.slice(0, FIELDS.findIndex((f) => f.key === key)).map((f) => f.key);
  let insert = 0;
  page.forEach((f, i) => {
    if (earlier.some((k) => same(k, f.key))) insert = i + 1;
  });
  return [...page.slice(0, insert), { key, value }, ...page.slice(insert)];
}
