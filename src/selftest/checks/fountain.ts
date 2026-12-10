import type { CheckDef } from '../../app/types';
import { read, write } from '../../core/fountain';
import { isEncodingError } from '../../core/model';

const SAMPLE = [
  'Title: Self-test',
  '',
  'INT. ROOM - NIGHT',
  '',
  '= A summary.',
  '',
  'MAYA (V.O.)',
  '(quietly)',
  'Is this **seat** taken?',
  '',
  '> THE END <',
  '',
  '/* page-one',
  'paper: a4',
  'scratchpad:',
  'notes *\\/ here',
  '*/',
  '',
].join('\r\n');

/** The Fountain reader and writer round-trip a sample byte for byte in this engine. */
const fountain: CheckDef = {
  name: 'fountain-round-trip',
  run() {
    const doc = read(new TextEncoder().encode(SAMPLE));
    if (isEncodingError(doc)) throw new Error(doc.message);
    if (write(doc) !== SAMPLE) throw new Error('round trip changed the bytes');
    const types = doc.blocks.map((b) => (b.kind === 'element' ? b.type : b.kind)).join(',');
    if (types !== 'scene_heading,character,parenthetical,dialog,raw') throw new Error(`unexpected blocks: ${types}`);
    if (doc.paper !== 'a4' || doc.scratchpad !== 'notes */ here') throw new Error('page-one block not read');
    if (!isEncodingError(read(new Uint8Array([0xff])))) throw new Error('invalid UTF-8 was not reported');
    return `${doc.blocks.length} blocks, round trip exact`;
  },
};

export default fountain;
