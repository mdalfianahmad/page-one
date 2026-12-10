// Storyline colours (DESIGN.md), assigned in order of first appearance in the file; after the sixth
// the list repeats. PRD US-058-AC5 asks for at least 3:1 against the card in BOTH themes: three of the
// DESIGN.md colours fall short on one card (2 on light, 4 and 6 on dark), so those use a nearby shade
// in that theme. The values here and in storylines.css are the same (a test checks it).

export interface StorylineColour {
  fill: string;
  /** Text drawn on the fill. */
  text: string;
}

export const STORYLINE_COLOURS: Record<'light' | 'dark', readonly StorylineColour[]> = {
  light: [
    { fill: '#0F766E', text: '#FFFFFF' },
    { fill: '#B7791F', text: '#1B1F26' },
    { fill: '#64748B', text: '#FFFFFF' },
    { fill: '#9F3A52', text: '#FFFFFF' },
    { fill: '#4D7C3A', text: '#FFFFFF' },
    { fill: '#8A5A2B', text: '#FFFFFF' },
  ],
  dark: [
    { fill: '#0F766E', text: '#FFFFFF' },
    { fill: '#F2A93B', text: '#1B1F26' },
    { fill: '#64748B', text: '#FFFFFF' },
    { fill: '#C04D69', text: '#FFFFFF' },
    { fill: '#4D7C3A', text: '#FFFFFF' },
    { fill: '#9C6530', text: '#FFFFFF' },
  ],
};

/** 1 to 6: the colour of storyline `name` among `names` (in order of first appearance); 0 when not listed. */
export function storylineColour(name: string, names: readonly string[]): number {
  const i = names.indexOf(name);
  return i < 0 ? 0 : (i % 6) + 1;
}

/** The class that colours a swatch: `storyline-c1`…`storyline-c6`, or `storyline-none` (DESIGN.md: colour 3's grey). */
export const colourClass = (name: string | null, names: readonly string[]): string =>
  name === null || storylineColour(name, names) === 0 ? 'storyline-none' : `storyline-c${storylineColour(name, names)}`;
