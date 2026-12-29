// INDENT: an empty stretch of the rack, as wide as one likes, that moves the modules after it to the right. It has no jacks
// and no sound; the frame in ui/Panel.tsx draws it, and its edge, ui/panels/indent.tsx, sets how wide it is.
import { AudioModule } from '../audio/AudioModule';
import { moduleColor } from '../core/moduleGroups';
import { param } from '../core/params';
import type { ModuleSpec } from '../core/types';

/** Nothing to hear. */
class IndentAudio extends AudioModule {}

const indent: ModuleSpec = {
  def: {
    type: 'indent', name: 'INDENT', full: 'Empty space in a row', hp: 8, color: moduleColor('indent'),
    params: [param('width', 'Width', 1, 80, 8, { step: 1, norand: true, noauto: true, fmt: v => `${Math.round(v)} HP` })],
    inputs: [], outputs: [], spaceOf: 'width',
  },
  doc: {
    purpose: 'Leaves empty space at the left of the modules after it.',
    about: 'An empty stretch of the rack that only arranges it: put first on a row, it indents the row, and between two modules it keeps them apart. It has no jacks and no effect on the sound. Use it to place modules under the ones they belong to in the row above.',
    params: { width: 'How wide the space is, in HP, the unit in which the width of modules is counted. An LFO is some 8 HP wide. Drag the right edge of the space to change it.' },
    inputs: {}, outputs: {},
    usage: [
      'Add it, then drag it in front of the module that should be moved to the right. The rack rearranges itself while you drag.',
      'Drag its right edge to make it wider or narrower. With the edge in focus, the left and right arrow keys do the same.',
      'Click the space to select it, then press Delete to remove it, or right-click it for its menu. On a touch screen, hold a finger on it.',
    ],
    tips: ['To indent a row of your own, put NEW ROW first and INDENT after it.', 'It is never wider than the rack, so a narrow window may wrap the modules after it to the next row.'],
  },
  audio: IndentAudio,
};

export default indent;
