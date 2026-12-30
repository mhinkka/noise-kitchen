// The documentation of the main view: the window as a whole, with the toolbar at its top.
import { EVERYWHERE, OTHER_INSTRUMENTS, PLAYING } from './sharedKeys';
import { toolGroup, type ViewGuide } from './types';

/** The main view. */
export const MAIN_GUIDE: ViewGuide = {
  id: 'main',
  title: 'Main view',
  about: 'The whole window: the toolbar at the top, which plays and records the song in every view, the tracks and the instrument under it, and the status bar at the bottom.',
  usage: [
    'Choose what you see with the three view buttons: the tracks, the tracks above the instrument, or the instrument alone. With both on show, drag the divider between them to share the space.',
    'Press Play. The song plays from the playhead and stops by itself after its last bar. To hear a part over and over, drag along the strip above the bar numbers of the tracks.',
    'To record, switch on R on a track, press Record and play. Press Record again to stop recording; the song plays on.',
    'Try things freely: Undo takes back up to 200 steps, and says what each did.',
    'Save the song in the Song menu (Ctrl+S). It stays in this browser, so make a backup in Settings now and then.',
    'Every view has a guide like this one: press the ? at the right end of its toolbar, or choose it at the top of this window.',
  ],
  controls: [
    toolGroup('main', 'The toolbar at the top', {
      undo: 'Takes back the last step, or does it again. Point at a button to read what the step was. Hold it, or right-click it, for a list of all steps, where a click goes straight to one.',
      view: 'Shows the tracks, the tracks and the instrument, or the instrument alone.',
      select: 'On a touch screen: while it is on, a tap adds a clip, note, piece or module to the selection or takes it away.',
      play: 'The first button goes back to the start of the song, and the second plays or stops it. The last pauses all sound: nothing is computed until you resume.',
      record: 'Records what you play on the track with R on, or the microphone if its Mic is on too. The arrow beside it has more: recording knobs too, notes as a new take, only the marked part (Punch in), starting by itself as you begin to play, and capturing what you played without recording.',
      metronome: 'Clicks along with recordings. The arrow beside it has the count-in and its length, and Always on, for clicks at any time.',
      loop: 'Plays the marked part of the song over and over. Mark it on the strip above the bar numbers. Out of the loop, the playhead goes to it.',
      place: 'The bar and beat where the song is, and its length. The bar behind fills as the song goes on. While the tracks show, press or drag it to move the part of the song that you see; elsewhere it moves along the song.',
      tempo: 'The tempo where the playhead is, in beats per minute. Type a number and press Enter, or right-click the bar numbers of the tracks to change it from some bar on.',
      mixer: 'Shows every track as a strip with its fader, pan, sends and meter, and the master volume, in place of the timeline.',
      lyrics: 'Shows the lyrics large, over a picture that moves with the music. You write the words and set their times there too.',
      line: 'Shows only when you have turned a knob that follows a line, which leaves the line. Click it to put such knobs back on their lines. Stopping the song does the same.',
      cpu: 'Estimates how much of the computer the sound and the display take. Near 100% the sound begins to crackle. Click it for the share of each track and module. Settings can hide it.',
    }),
    {
      title: 'Always at the right end',
      entries: [
        { name: '⋯', text: 'Has the tools that do not fit in the toolbar. In Settings, under Toolbars, you choose which always stay, or let a toolbar take several lines.' },
        { name: '?', text: 'Opens the guide of the view. Every toolbar has one.' },
        { name: 'Settings', text: 'The cog: the look of the app, audio, microphone and MIDI devices, toolbars, colours, backups, Welcome and About. The assistant is set up there too, if you want one.' },
      ],
    },
    {
      title: 'Between and around the views',
      entries: [
        { name: 'Divider', text: 'Drag it to share the space between the tracks and the instrument. Double-click it to show one of them alone.' },
        { name: 'Add track and Add module', text: 'The strips at the left edge of the tracks and the instrument. Click one to open its list, search it by name or by what things do, and click an entry to add it. The star keeps an entry at the top.' },
        { name: 'Tooltips', text: 'Point at nearly anything, or hold a finger on it, to read what it does. A click on the tooltip of an instrument, a song or a module opens its properties.' },
      ],
    },
    {
      title: 'The status bar at the bottom',
      entries: [
        { name: 'Cursor', text: 'Where the line under the mouse is, as bar and beat, and in seconds from the start of the song.' },
        { name: 'Playhead', text: 'Where the song plays, or will play from.' },
        { name: 'Clip', text: 'Where the selected clip starts and how long it is. With several, from the start of the first to the end of the last.' },
        { name: 'Selection', text: 'The same for what is selected in the piano roll, the drum editor, the audio editor or a take, also while you draw it.' },
        { name: 'Song', text: 'How long the song is. In a narrow window this goes first. The bar is hidden while the instrument shows alone.' },
      ],
    },
  ],
  keys: [
    EVERYWHERE,
    { title: 'Instruments', entries: OTHER_INSTRUMENTS },
    PLAYING,
    {
      title: 'Menus and lists',
      entries: [
        { keys: ['↑', '↓', 'Home', 'End'], does: 'Move in it' },
        { keys: ['→', '←'], does: 'Go into a sub-menu or a heading, and back' },
        { keys: ['Enter', 'Space'], does: 'Choose the entry' },
        { keys: ['Esc'], does: 'Close a menu or a dialog, or give up a drag' },
      ],
    },
    {
      title: 'The divider between the views',
      entries: [
        { keys: ['↑', '↓', 'Home', 'End'], does: 'Move it' },
        { keys: ['Enter'], does: 'Show one of them alone' },
      ],
    },
    { title: 'Assistant, once it is set up', entries: [{ keys: ['Ctrl+I'], does: 'Open or fold the assistant' }] },
  ],
};
