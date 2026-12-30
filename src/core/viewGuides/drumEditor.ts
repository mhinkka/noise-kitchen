// The documentation of the drum editor.
import { EVERYWHERE, PLAYING, TAKE_KEYS } from './sharedKeys';
import { AROUND_NOTES, BEAT_KEYS, NOTE_MOUSE, NOTE_TOOLS, noteKeys, STEP_KEYS } from './sharedNotes';
import { toolGroup, type ViewGuide } from './types';

/** The drum editor. */
export const DRUMS_GUIDE: ViewGuide = {
  id: 'drums',
  title: 'Drum editor',
  about: 'The hits of one clip on a grid, with a row for each drum by name. It opens when you double-click a clip on a track whose instrument has a drum kit.',
  usage: [
    'Click a cell to put a hit there, and click it again to take it away.',
    'Drag along a row to paint a hit into every cell. Snap says how long a cell is: try 1/16.',
    'Drag across the strip under the grid, with Velocity in Lane, to make some hits softer. That gives a beat its feel.',
    'Choose which drums have a row with Drums… in the corner over their names.',
    'To play the beat in yourself, switch on the loop, press Record and strike the drums. Each round adds to the hits.',
  ],
  controls: [
    toolGroup('roll', 'The toolbar', {
      ...NOTE_TOOLS,
      select: 'With it on, a drag selects the hits in a rectangle, and a click adds a hit to the selection. With it off, you write hits. On a touch screen it is in the toolbar at the top.',
      step: 'Writes hits one after another without playing in time: strike a drum, and it goes to the bright column, which then moves on by the length in Snap. ← and Rest go back or leave a step empty.',
      drums: 'Click to see the same clip with piano keys and the lengths of the notes.',
      stamp: null,
      follow: null,
      lane: 'What the strip under the grid shows and paints: velocity, pitch bend, modulation, volume or pan, or under Knobs the line of a knob that moves along the song. A dot marks those the clip has.',
      snap: 'How long a cell of the grid is. The hits you record go to it too (hold Alt while dragging to leave it).',
      scale: null,
    }),
    {
      title: 'The drums and their rows',
      entries: [
        { name: 'Names at the left', text: 'Press one to hear the drum. Right-click it for what else can be done with it, such as choosing the pad that plays it. A drum that was given another sound, with the cog on KIT, is called by that sound.' },
        { name: 'Drums…', text: 'Chooses which drums have a row: the usual ones, those used, those on the pads of your controller, or any you pick. It also says which pad plays which drum. It is kept with the instrument.' },
        { name: 'Line under the rows', text: 'Tells of drums without a row that have hits in the clip or were just played. Show gives them one.' },
        { name: 'Right-click', text: 'On hits: copy, cut, duplicate, quantize and more. On an empty cell: paste there.' },
      ],
    },
    AROUND_NOTES,
  ],
  keys: [
    noteKeys('Move the selected hits to the drum above or below'),
    BEAT_KEYS,
    { title: 'With the mouse', entries: NOTE_MOUSE },
    STEP_KEYS,
    TAKE_KEYS,
    PLAYING,
    EVERYWHERE,
  ],
};
