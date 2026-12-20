// NEW ROW: a bare strip that makes the module after it start on a new row of the rack. It has no jacks and no sound; the
// frame in ui/Panel.tsx draws it, and the row break after it.
import { AudioModule } from '../audio/AudioModule';
import { moduleColor } from '../core/moduleGroups';
import type { ModuleSpec } from '../core/types';

/** Nothing to hear. */
class NewRowAudio extends AudioModule {}

const newrow: ModuleSpec = {
  def: { type: 'newrow', name: 'NEW ROW', full: 'Starts a new row', hp: 1, color: moduleColor('newrow'), params: [], inputs: [], outputs: [], rowBreak: true },
  doc: {
    purpose: 'Makes the next module start on a new row of the rack.',
    about: 'A narrow strip that only arranges the rack: whatever comes after it starts on a new row. It has no jacks, no knobs and no effect on the sound. Use it to give each part of a large instrument a row of its own, such as the drums, the bass and the mixer.',
    params: {}, inputs: {}, outputs: {},
    usage: [
      'Add it, then drag it in front of the module that should come first on the new row. The rack rearranges itself while you drag.',
      'Drag it to the right, into the empty end of its row, to bring modules up from the next row: each moves there as soon as it fits before the strip.',
      'Click the strip to select it, then press Delete to remove it, or right-click it for its menu. On a touch screen, hold a finger on it.',
    ],
    tips: ['A row never holds two strips. One right after another, such as a pasted copy, stands at the start of the next row; drag it right to bring modules up before it.', 'Rows still wrap by themselves where the window is too narrow for them.'],
  },
  audio: NewRowAudio,
  Panel: () => null,
};

export default newrow;
