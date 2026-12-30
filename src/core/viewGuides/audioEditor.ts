// The documentation of the audio editor, which the code calls the recording editor.
import { EVERYWHERE, OFF_GRID, PLAYING, TAKE_KEYS, ZOOMING } from './sharedKeys';
import { toolGroup, type ViewGuide } from './types';

/** The audio editor. */
export const SAMPLE_GUIDE: ViewGuide = {
  id: 'sample',
  title: 'Audio editor',
  about: 'The recordings and samples of one track, large, to cut, move, trim, fade and tune. It opens when you double-click a recording. The sound itself is never changed, so everything can be undone.',
  usage: [
    'Zoom in until you see the wave clearly. The pieces lie where they are in the song.',
    'To cut, switch on Split and click where. Then drag the pieces to move them, and their ends to trim them.',
    'To take out a word or a noise, switch on Select part and drag over it. Delete closes the gap, and Make silent in its menu leaves it.',
    'Drag the line across a piece up or down for its volume, and the round handles at its top corners to fade it in or out.',
    'For drums or a rhythm that is a little off: switch on Hits to see where they are struck, then put them on the beat from the menu of the piece.',
  ],
  controls: [
    toolGroup('recording', 'The toolbar', {
      close: 'Goes back to what was there before, the instrument or only the tracks (Esc).',
      clip: 'The track, and the name of the sample.',
      play: 'Plays the selected part or pieces, or all recordings of the track. The second button is the loop: with it on, they go round until you stop. For a clip of the launch grid, one button launches it.',
      others: 'Lets you hear only this track.',
      part: 'With it on, a drag over the wave selects a part, to copy, cut, silence or delete it, or to paste over it. Drag its borders to change it.',
      split: 'With it on, a click on a piece cuts it there, on the grid of Snap.',
      hits: 'Marks where drums, notes or words are struck. Click the flag of a mark to cut there. The slider beside it marks fewer or more.',
      says: 'How long the selected piece or part is and where it starts, in seconds and in beats.',
      volume: 'How loud the selected pieces are, in dB. 0 is as recorded.',
      transpose: 'Plays the selected pieces higher or lower, in semitones, at the same length.',
      back: 'Plays the selected pieces from the end to the start.',
      tempo: 'Whether the selected pieces follow the tempo of the song or keep their own speed.',
      snap: 'The grid that pieces, their ends and cuts keep to (hold Alt to leave it).',
      lane: 'Shows a strip under the pieces to paint their volume or pitch along time, or to change the line of a knob that moves along the song: click to add a point, and drag points. Clear takes away what is there under the pieces.',
      zoom: 'Shows less or more. Two fingers do the same on a touch screen.',
    }),
    {
      title: 'On a piece',
      entries: [
        { name: 'Wave', text: 'Drag it to move the piece. Dropped on another in a row of pieces that touch, it changes places with it.' },
        { name: 'Ends', text: 'Drag one to trim the piece. What you trim stays in the recording, so you can draw it out again.' },
        { name: 'Line across', text: 'The volume of the piece. All selected pieces change by as much.' },
        { name: 'Round handles', text: 'Drag one in from a top corner to fade the piece in or out.' },
        { name: 'Slanted grip', text: 'In a bottom corner: makes the piece last longer or shorter at the same pitch.' },
        { name: 'Number such as 2/3', text: 'The take that plays, of those there are. Click it to choose another or to combine parts.' },
        { name: 'Right-click', text: 'Everything else: put in tune, remove silence, split at the hits, fit to the tempo, make notes of a melody, join pieces, and the properties of the sample.' },
      ],
    },
    {
      title: 'Around the pieces',
      entries: [
        { name: 'Bar numbers', text: 'Drag along them to choose beats, which are also the loop of the song.' },
        { name: 'Rows of takes', text: 'Under the waves, where the track has takes. Drag along a take to have that part play.' },
      ],
    },
  ],
  keys: [
    {
      title: 'Pieces',
      entries: [
        { keys: ['Tab'], does: 'Go to the next piece or handle' },
        { keys: ['←', '→'], does: 'Move the selected pieces along the grid' },
        { keys: ['Shift+←', 'Shift+→'], does: 'Make them shorter or longer' },
        { keys: ['Ctrl+E'], does: 'Split at the playhead' },
        { keys: ['Q'], does: 'Put the pieces on the beat' },
        { keys: ['Shift+Q'], does: 'Stretch the recordings so that their hits are on the beat' },
        { keys: ['Ctrl+C', 'Ctrl+X', 'Ctrl+V'], does: 'Copy, cut and paste. They go where the mouse is, or else to the playhead' },
        { keys: ['Ctrl+D'], does: 'Duplicate right after' },
        { keys: ['Ctrl+A'], does: 'Select all' },
        { keys: ['Del'], does: 'Remove the selected pieces, or the takes that play' },
        { keys: ['Esc'], does: 'End Split; else close the view' },
      ],
    },
    {
      title: 'With a part selected',
      entries: [
        { keys: ['Ctrl+C', 'Ctrl+X', 'Ctrl+V'], does: 'Copy the part, cut it out, or paste over it' },
        { keys: ['Del'], does: 'Delete it and close the gap' },
        { keys: ['Shift+Del'], does: 'Make it silent and leave the gap' },
        { keys: ['←', '→'], does: 'Move a border, once Tab has reached it' },
        { keys: ['Esc'], does: 'Select nothing' },
      ],
    },
    {
      title: 'The volume line or a fade with the focus',
      entries: [
        { keys: ['←', '→', '↑', '↓'], does: 'Change it a little' },
        { keys: ['Shift+←', 'Shift+→'], does: 'Change it by more' },
      ],
    },
    { title: 'Playing', entries: [{ keys: ['Shift+Space'], does: 'Play the selected part or pieces' }] },
    {
      title: 'With the mouse',
      entries: [
        { keys: ['Shift+click', 'Ctrl+click'], does: 'Select more pieces' },
        { keys: ['Ctrl+drag'], does: 'Copy pieces' },
        { keys: ['Shift+drag'], does: 'On an end: stretch the piece at the same pitch' },
        OFF_GRID,
        { keys: ['Shift+mouse wheel'], does: 'Scroll along the song' },
        ZOOMING,
      ],
    },
    TAKE_KEYS,
    PLAYING,
    EVERYWHERE,
  ],
};
