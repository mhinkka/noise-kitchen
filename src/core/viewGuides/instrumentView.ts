// The documentation of the instrument view: the rack of modules, and the cables between them.
import { EVERYWHERE, OTHER_INSTRUMENTS, PLAYING, ZOOMING } from './sharedKeys';
import { toolGroup, type ViewGuide } from './types';

/** The instrument view. */
export const INSTRUMENT_GUIDE: ViewGuide = {
  id: 'instrument',
  title: 'Instrument view',
  about: 'The rack: the modules that the instrument of one track is built of, and the cables between them. What you change is heard at once, also while the song plays.',
  usage: [
    'Choose the instrument to see by clicking the name of its track, or load another from the Instrument menu.',
    'Add modules from Add module at the left: click one, or type what it should do, such as reverb.',
    'Drag from one jack to another to add a cable. An output can feed several inputs, and an input adds up all that is plugged into it. To be heard, the sound has to reach AUDIO.',
    'Drag a knob up and down to turn it, and double-click it for its usual value.',
    'To play the instrument from its track, its notes have to come in through TRACK IN: patch the V/Oct and Gate of that module.',
    'Press the ? of a module to read what it does, with every knob and jack.',
    'Save the instrument from the Instrument menu to use it in other songs.',
  ],
  controls: [
    toolGroup('rack', 'The toolbar over the rack', {
      menu: 'New instruments and templates, all instruments by category or by module, saving, sharing, exporting, and the properties. The arrows beside it go through the instruments of the same category.',
      switches: 'The switches of the track that plays the instrument: ON, R, M, S, the microphone and F, as in the track view.',
      mix: 'The volume and pan of that track.',
      zoom: 'The size of the rack, from 25 to 200%. Click the % for 100%. Two fingers do the same on a touch screen.',
      cables: 'Hides the cables, so that you see and reach the panels, or shows them again. The slider makes them see-through.',
    }),
    {
      title: 'On a module',
      entries: [
        { name: 'Name', text: 'Click it to select the module, and drag it to move the module. Right-click it for its menu: copy, duplicate, bypass, presets, properties, and turning the knobs to usual or random values.' },
        { name: '?', text: 'Opens the documentation of the module.' },
        { name: '×', text: 'Removes the module.' },
        { name: 'Knobs', text: 'Drag up and down, or use the mouse wheel. Right-click one to type a value, to have it follow a line along the song (Automate), or to turn it with a MIDI control (MIDI learn). An orange mark shows where the original instrument had it.' },
        { name: 'Sub-patches', text: 'Several modules can be put into one: select them and choose Make sub-patch in the menu. Double-click its name to look inside; the path over the rack leads back out.' },
      ],
    },
    {
      title: 'Jacks and cables',
      entries: [
        { name: 'Jack', text: 'Point at it, or tap it, to see the voltage in it now. Drag from a plugged jack to move that end of the cable. Right-click a plugged jack to remove its cable, and an empty input to patch it from the track.' },
        { name: 'Thick cable', text: 'Carries several voices at once, for chords.' },
        { name: 'Cable', text: 'Click it for the next colour, right-click it to choose one, and double-click it to remove it.' },
      ],
    },
    {
      title: 'Laying out the rack',
      entries: [
        { name: 'Selecting several', text: 'Drag a rectangle over the empty rack. What you then do in the menu of one of them is done to all.' },
        { name: 'NEW ROW and INDENT', text: 'Modules that start a new row, or leave empty space in one. NOTE holds text of your own.' },
      ],
    },
  ],
  keys: [
    {
      title: 'Modules',
      entries: [
        { keys: ['Ctrl+C'], does: 'Copy the selected modules; with none selected, the whole instrument' },
        { keys: ['Ctrl+V'], does: 'Paste after the selected module' },
        { keys: ['Ctrl+Shift+V'], does: 'Paste with the cables that came in from other modules' },
        { keys: ['Ctrl+D'], does: 'Duplicate' },
        { keys: ['Ctrl+Shift+D'], does: 'Duplicate with those cables' },
        { keys: ['Ctrl+E'], does: 'Bypass, or stop bypassing' },
        { keys: ['Ctrl+G'], does: 'Make a sub-patch of the selected modules' },
        { keys: ['Ctrl+Shift+G'], does: 'Take a sub-patch apart' },
        { keys: ['Ctrl+A'], does: 'Select all modules' },
        { keys: ['Del'], does: 'Remove the selected modules' },
        { keys: ['Esc'], does: 'Give up MIDI learn or a drag, then select none, then step out of a sub-patch' },
      ],
    },
    {
      title: 'A knob with the focus',
      entries: [
        { keys: ['↑', '↓', '←', '→'], does: 'Turn it' },
        { keys: ['Shift+↑', 'Shift+↓'], does: 'Turn it finely' },
        { keys: ['Enter'], does: 'Type a value' },
      ],
    },
    {
      title: 'With the mouse',
      entries: [
        { keys: ['Ctrl+drag'], does: 'From a plugged jack: add another cable' },
        { keys: ['Shift+drag'], does: 'On a knob: turn it finely' },
        { keys: ['Shift+click'], does: 'On a name: add the module to the selection' },
        ZOOMING,
      ],
    },
    { title: 'Instruments', entries: OTHER_INSTRUMENTS },
    PLAYING,
    EVERYWHERE,
  ],
};
