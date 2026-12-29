// NOTE: text on the rack, to say how an instrument is played or what a part of it does. It has no jacks and no sound.
import { AudioModule } from '../audio/AudioModule';
import { moduleColor } from '../core/moduleGroups';
import { widthParam } from '../core/params';
import type { ModuleSpec } from '../core/types';

/** Nothing to hear. */
class NoteAudio extends AudioModule {}

const note: ModuleSpec = {
  def: {
    type: 'note', name: 'NOTE', full: 'Text on the rack', hp: 14, color: moduleColor('note'),
    params: [widthParam(8, 60, 14)],
    inputs: [], outputs: [], widthOf: 'width',
  },
  doc: {
    purpose: 'Holds text: a title, how to play the instrument, or what the modules beside it do.',
    about: 'A piece of paper for the rack. Write on it what to press first, what a group of modules does, or what you mean to try next. The text is saved with the instrument and goes along when you share it. It has no jacks and no effect on the sound.',
    params: { width: 'How wide it is, in HP, the unit in which the width of modules is counted. Drag its right edge to change it.' },
    inputs: {}, outputs: {},
    usage: [
      'Click Write, or double-click the paper, and type. Click anywhere else when you are done; Esc does the same.',
      'Put it in front of the modules it tells about: drag it by its name.',
      'Drag its right edge to make it wider or narrower. With the edge in focus, the left and right arrow keys do the same.',
    ],
    tips: [
      'A line that starts with # is a heading, and one that starts with - an item of a list. Put two stars around **words** to make them bold.',
      'What an instrument is about as a whole can also go in its description, in Instrument properties: menus show it.',
    ],
    extra: { write: { label: 'Write', text: 'Opens the text to change it.' } },
  },
  audio: NoteAudio,
};

export default note;
