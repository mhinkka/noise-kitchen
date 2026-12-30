// The documentation of the piano roll.
import { EVERYWHERE, PLAYING, TAKE_KEYS } from './sharedKeys';
import { AROUND_NOTES, BEAT_KEYS, NOTE_MOUSE, NOTE_TOOLS, noteKeys, STEP_KEYS } from './sharedNotes';
import { toolGroup, type ViewGuide } from './types';

/** The piano roll. */
export const ROLL_GUIDE: ViewGuide = {
  id: 'roll',
  title: 'Piano roll',
  about: 'The notes of one clip: higher notes are further up, later ones further right, and long notes are long bars. It opens when you double-click a clip of notes.',
  usage: [
    'Click an empty place to write a note, or drag to draw how long it is. The next note gets the same length.',
    'Drag a note to move it, drag its ends to change its length, and double-click it to remove it.',
    'To select several, switch on Select and drag a rectangle over them. What you then do to one is done to all.',
    'Press the keys at the left to hear the instrument, or play it from the computer keyboard or MIDI with R on for the track.',
    'Choose a key for the song in the track view, and switch on Scale here, so that new notes always fit.',
    'Choose Velocity in Lane, and paint under the notes how hard each is played.',
  ],
  controls: [
    toolGroup('roll', 'The toolbar', {
      ...NOTE_TOOLS,
      select: 'With it on, a drag selects the notes in a rectangle, and a click adds a note to the selection. With it off, you write notes. On a touch screen it is in the toolbar at the top.',
      step: 'Writes notes one after another without playing in time: play a note or a chord, and it goes to the bright column, which then moves on by the length in Snap. ← and Rest go back or leave a step empty.',
      drums: 'Shows a row for each drum in place of the piano keys. Only for instruments with a drum kit.',
      stamp: 'What a click writes: one note, or a whole chord on the note you click.',
      follow: 'Shows for a clip that follows the chords of the song: the notes you see are bent to the chord at each place.',
      lane: 'What the strip under the notes shows and paints: velocity, pitch bend, modulation, volume or pan, or under Knobs the line of a knob that moves along the song. A dot marks those the clip has.',
      snap: 'The grid that notes keep to (hold Alt while dragging to leave it).',
      scale: 'Keeps new and moved notes in the key of the song. Shows once the song has a key.',
    }),
    {
      title: 'The notes and the keys',
      entries: [
        { name: 'Keys at the left', text: 'Press them to hear the notes. They light up when something plays them.' },
        { name: 'Dark rows', text: 'Notes outside the key of the song; without a key, the black keys of the piano.' },
        { name: 'Right-click', text: 'On notes: copy, cut, duplicate, quantize and more. On an empty place: paste there.' },
      ],
    },
    AROUND_NOTES,
  ],
  keys: [
    noteKeys('Move the selected notes a step up or down, within the key if Scale is on', [
      { keys: ['Shift+↑', 'Shift+↓'], does: 'Move them an octave' },
      { keys: ['Alt+↑', 'Alt+↓'], does: 'Move them a semitone, also out of the key' },
    ]),
    BEAT_KEYS,
    { title: 'With the mouse', entries: [...NOTE_MOUSE, { keys: ['Alt+click'], does: 'Write a note outside the key, or off the grid' }] },
    STEP_KEYS,
    TAKE_KEYS,
    PLAYING,
    EVERYWHERE,
  ],
};
