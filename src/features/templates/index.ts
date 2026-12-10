// Beat templates are data files in this folder, one per template (PRD: Fountain file format).
export interface BeatTemplate {
  id: string;
  label: string;
  beats: string[];
}

const files = import.meta.glob('./*.json', { eager: true, import: 'default' }) as Record<string, BeatTemplate>;

/** Free first, then the others by label. */
export const TEMPLATES: BeatTemplate[] = Object.values(files).sort((a, b) =>
  a.id === 'free' ? -1 : b.id === 'free' ? 1 : a.label.localeCompare(b.label),
);

export function template(id: string): BeatTemplate {
  const t = TEMPLATES.find((x) => x.id === id);
  if (!t) throw new Error(`Unknown beat template: ${id}`);
  return t;
}
