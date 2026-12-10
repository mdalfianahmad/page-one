import type { CheckDef } from '../../app/types';
import { beats, emptyBeatCount, scenes } from '../../core/derive';
import { read } from '../../core/fountain';
import { layout } from '../../core/layout';
import { isEncodingError } from '../../core/model';
import type { Doc, LayoutPage } from '../../core/model';
import { sha256Hex } from '../../core/sync';
import lateShiftText from '../../../fixtures/late-shift.fountain?raw';
import lateShiftGolden from '../../../tests/golden/fixtures/late-shift.json';
import featureGolden from '../../../tests/golden/fixtures/feature-120.json';

function readFixture(name: string, text: string): Doc {
  const d = read(new TextEncoder().encode(text));
  if (isEncodingError(d)) throw new Error(`${name}: ${d.message}`);
  return d;
}

/** SHA-256 of the JSON of `pages` with `blockId` removed from every line (PRD: Page layout). */
function layoutHash(pages: LayoutPage[]): Promise<string> {
  const stripped = pages.map((p) => ({ number: p.number, lines: p.lines.map(({ blockId: _drop, ...rest }) => rest) }));
  return sha256Hex(JSON.stringify(stripped));
}

/**
 * Fountain reader, layout engine, and derive module together on the fixtures, in this engine: the late-shift
 * layout hash (US-040-AC4), the feature-120 page count and first lines (US-041-AC4), and late-shift's derived
 * scenes and beats (US-096). Expected values are the committed goldens and the PRD's numbers.
 */
const core: CheckDef = {
  name: 'core-integration',
  async run() {
    const lateShift = readFixture('late-shift', lateShiftText);
    const lsLayout = layout(lateShift, { paper: lateShift.paper ?? 'letter' });
    const lsHash = await layoutHash(lsLayout.pages);
    if (lsHash !== lateShiftGolden.sha256) throw new Error(`late-shift layout hash ${lsHash} differs from the golden ${lateShiftGolden.sha256}`);

    const lsScenes = scenes(lateShift, lsLayout);
    const perBeat = beats(lateShift, lsLayout).map((b) => b.sceneIds.length).join(',');
    const { empty, total } = emptyBeatCount(lateShift);
    if (lsScenes.length !== 6 || perBeat !== '1,0,2,1,1,1,0' || empty !== 2 || total !== 7) {
      throw new Error(`late-shift derived data differs: ${lsScenes.length} scenes, per beat ${perBeat}, ${empty} of ${total} empty beats`);
    }

    const { default: featureText } = await import('../../../fixtures/feature-120.fountain?raw');
    const feature = readFixture('feature-120', featureText);
    const { pages } = layout(feature, { paper: feature.paper ?? 'letter' });
    const firstLines = pages.map((p) => p.lines[0]?.text ?? '');
    if (pages.length !== featureGolden.pageCount) throw new Error(`feature-120 has ${pages.length} pages, golden ${featureGolden.pageCount}`);
    const differs = firstLines.findIndex((l, i) => l !== featureGolden.firstLines[i]);
    if (differs !== -1) throw new Error(`feature-120 page ${differs + 1} starts with a different line than the golden`);
    const firstHash = await sha256Hex(firstLines.join('\n'));

    return `late-shift sha256 ${lsHash}; feature-120 ${pages.length} pages, first lines sha256 ${firstHash}`;
  },
};

export default core;
