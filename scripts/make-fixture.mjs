#!/usr/bin/env node
// Generates fixtures/feature-120.fountain (seeded, exactly 120 US Letter pages through src/core/layout) and fixtures/messy-ai.fountain.
// Deterministic: the same seed always writes the same bytes. Run: npm run fixtures
import { writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const FIXTURES = resolve(dirname(fileURLToPath(import.meta.url)), '../fixtures');
const SEED = 120;
const TARGET_PAGES = 120;
const LINES_PER_PAGE = 52; // US Letter body lines (PRD: Page layout)
const WIDTH = { scene_heading: 60, action: 60, character: 40, dialog: 35, parenthetical: 30, transition: 60 };
// Page-break rules leave some lines unused, so the line estimate below is not the page count.
// FILL is tuned so that src/core/layout lays the result out to exactly TARGET_PAGES pages
// (0.980-0.986 all give 120; 0.93 gave 114). tests/core/integration/fixtures.test.ts asserts 120,
// so a change to this script or to the layout rules that moves the count fails there.
const FILL = 0.983;

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const rand = mulberry32(SEED);
const pick = (list) => list[Math.floor(rand() * list.length)];
const between = (lo, hi) => lo + Math.floor(rand() * (hi - lo + 1));

const PLACES = ['LAUNDROMAT', 'DINER', 'BUS DEPOT', 'ROOFTOP', 'PARKING GARAGE', 'NIGHT MARKET', 'HOSPITAL CORRIDOR', 'RADIO STATION', 'FERRY TERMINAL', 'CORNER SHOP'];
const TIMES = ['NIGHT', 'DAY', 'LATER', 'DAWN', 'CONTINUOUS'];
const NAMES = ['MAYA', 'DEV', 'ROSA', 'IKE', 'NADIA', 'OLD MAN', 'GUARD'];
const WORDS = 'the a light rain door table machine coffee pages shadow hum window street sign quiet late cold bright her his their slowly finally almost never steady loud open shut waits turns looks stops laughs reaches folds drops lifts counts listens watches remembers between under across toward behind'.split(' ');
const LINES = ['You said eleven.', 'I said eleven-ish.', 'That is not how this works.', 'Give me one more minute.', 'We are out of time.', 'Do you hear that?', 'It was never about the money.', 'Then what was it about?', 'Keep the change.', 'Not tonight.'];
const PARENS = ['(beat)', '(quietly)', '(not looking up)', '(to herself)', '(laughing)'];

function sentence(min, max) {
  const n = between(min, max);
  const words = Array.from({ length: n }, () => pick(WORDS));
  const s = words.join(' ');
  return s[0].toUpperCase() + s.slice(1) + '.';
}

function wrapCount(text, width) {
  let lines = 1;
  let col = 0;
  for (const word of text.split(' ')) {
    const len = word.length;
    if (col === 0) col = len;
    else if (col + 1 + len <= width) col += 1 + len;
    else {
      lines += 1;
      col = len;
    }
    while (col > width) {
      lines += 1;
      col -= width;
    }
  }
  return lines;
}

function feature() {
  const out = ['Title: Feature One Twenty', 'Author: Fixture Generator', 'Draft date: Seed 120', ''];
  let lines = 0;
  let scene = 0;
  const budget = Math.floor(TARGET_PAGES * LINES_PER_PAGE * FILL);
  const add = (text, kind, blank = true) => {
    lines += (blank ? 1 : 0) + wrapCount(text, WIDTH[kind]);
  };
  while (lines < budget) {
    scene += 1;
    if (scene % 12 === 1) out.push(`## Beat ${Math.ceil(scene / 12)}`, '');
    const heading = `${pick(['INT.', 'EXT.'])} ${pick(PLACES)} - ${pick(TIMES)}`;
    out.push(heading, '');
    add(heading, 'scene_heading');
    const parts = between(3, 8);
    for (let i = 0; i < parts && lines < budget; i++) {
      if (rand() < 0.45) {
        const text = Array.from({ length: between(1, 4) }, () => sentence(6, 16)).join(' ');
        out.push(text, '');
        add(text, 'action');
      } else {
        const name = pick(NAMES);
        const speech = [name];
        add(name, 'character');
        if (rand() < 0.3) {
          const p = pick(PARENS);
          speech.push(p);
          add(p, 'parenthetical', false);
        }
        const d = Array.from({ length: between(1, 4) }, () => pick(LINES)).join(' ');
        speech.push(d);
        add(d, 'dialog', false);
        out.push(...speech, '');
      }
    }
    if (scene % 9 === 0) {
      out.push('CUT TO:', '');
      add('CUT TO:', 'transition');
    }
  }
  out.push('/* page-one', 'paper: letter', 'scratchpad:', 'Generated fixture. Do not edit by hand; run npm run fixtures.', '*/', '');
  return out.join('\n');
}

// An imperfect file of the kind an AI tool writes: mixed-case names, a heading without INT./EXT.,
// dual dialogue, a centred line, uneven spacing, a stray note, CRLF line endings.
function messy() {
  const lines = [
    'Title: Messy AI Draft',
    'Author: An Assistant',
    '',
    'INT. DINER - NIGHT',
    '',
    'Neon buzzes. A booth by the window.',
    '',
    'Maya',
    'Is this seat taken?',
    '',
    'DEV',
    'Only by the ghost of my last good idea.',
    '',
    '',
    '.ROOFTOP - LATER',
    '',
    'Wind. The city below, all of it awake.',
    '',
    'MAYA',
    'We should go.',
    '',
    'DEV ^',
    'We should stay.',
    '',
    '> THE END OF THE BEGINNING <',
    '',
    '[[note: the assistant was unsure about this scene]]',
    '',
    'ext. bus depot - dawn',
    '',
    'rosa (v.o.)',
    'Some mornings arrive before you are ready.',
    '',
    'Smash cut to:',
    '',
    'FADE OUT.',
    '',
  ];
  return lines.join('\r\n');
}

writeFileSync(resolve(FIXTURES, 'feature-120.fountain'), feature());
writeFileSync(resolve(FIXTURES, 'messy-ai.fountain'), messy());
console.log('wrote fixtures/feature-120.fountain and fixtures/messy-ai.fountain');
