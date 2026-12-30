// The documentation of the track view: the tracks with their clips on the timeline, and the mixer and the grid of clips to launch, which take its place.
import { EVERYWHERE, OFF_GRID, OTHER_INSTRUMENTS, PLAYING, TAKE_KEYS, ZOOMING } from './sharedKeys';
import { toolGroup, type ViewGuide } from './types';

/** The heading of the grid of clips to launch, which the help button of its own toolbar opens. */
export const LAUNCH_SECTION = 'Launching clips';

/** The track view. */
export const TRACKS_GUIDE: ViewGuide = {
  id: 'tracks',
  title: 'Track view',
  about: 'The song along time: a row for each track, with clips of notes and recordings on it. Every track plays an instrument of its own.',
  usage: [
    'Add a track from Add track at the left: choose an instrument there, or New instrument for an empty one.',
    'Drag along an empty part of a track to draw a clip, or double-click for one bar. On a touch screen, hold a finger there and choose New clip here.',
    'Double-click a clip to open it: notes open in the piano roll or the drum editor, and a recording in the audio editor.',
    'Drag clips to move them, also to another track, and drag their ends to make them longer or shorter. Right-click one for everything else: copying, repeating, splitting, takes, and what can be done with a recording.',
    'Drop an audio file on a track to put it there, or a MIDI or tracker file to import it.',
    'Set the volume and pan in the head of the track, or open the Mixer in the toolbar at the top.',
    'Click the name of a track to open its instrument.',
  ],
  controls: [
    toolGroup('tracks', 'The toolbar over the tracks', {
      menu: 'New, saved and example songs, saving, sharing as a link, importing MIDI and tracker files, exporting, and the properties of the song.',
      launch: 'Shows a grid of clips to launch live in place of the timeline.',
      autoscroll: 'When on, the tracks and the editor scroll by themselves to the play position when it moves. When off, they stay where you scroll them.',
      bar: 'How long a bar is, such as 4/4 or 7/8. To change it from some bar on, right-click that bar number.',
      swing: 'Plays every second short note a little late, for a shuffling feel. The notes stay where you wrote them.',
      key: 'The key of the song, which the piano roll, the chords and the scale use. You can also transpose the whole song there.',
      sections: 'Shows a row for the parts of the song, such as verse and chorus. Click a bar there to begin one; drag a section to move it with all that is in it.',
      chords: 'Shows a row for the chords of the song. Click a bar there to put one. Clips and instruments can follow them.',
      lyrics: 'Shows a row for the words, each line where it is sung.',
      lines: 'When on, the lines that knobs follow go along with the clips you move or copy. Shows once a track has lines.',
      quantize: 'Moves the starts of the notes you record to this grid. Off keeps them as you played them.',
      snap: 'The grid that clips, the playhead and the line under the mouse keep to (hold Alt while dragging to leave it).',
      zoom: 'Shows less or more of the song. Two fingers do the same on a touch screen.',
    }),
    {
      title: 'Over the tracks',
      entries: [
        { name: 'Loop strip', text: 'Drag along the strip above the bar numbers to mark a part. The song goes round in it while Loop is on. Drag the mark or its ends to change it, click it to switch the loop on or off, and right-click it to remove it.' },
        { name: 'Bar numbers', text: 'Click or drag to move the playhead. Right-click a bar to change the tempo, the bar length or the key from there on, and to insert or delete bars on all tracks.' },
      ],
    },
    {
      title: 'The head of a track',
      entries: [
        { name: 'Dots', text: 'Drag them to reorder the tracks. Drop a track right on another to make a group.' },
        { name: 'Name', text: 'Click it to open the instrument. Double-click a name of the track’s own to change it.' },
        { name: 'Instrument', text: 'The ▾ gives the track another instrument, and ‹ › go through those of the same category.' },
        { name: 'ON', text: 'Switch it off to stop computing the track, which spares the computer.' },
        { name: 'R', text: 'Arms the track: you play it from the computer keyboard and MIDI, and Record records it.' },
        { name: 'M and S', text: 'M silences the track. S lets you hear only the tracks that have it on.' },
        { name: 'Microphone', text: 'Records the microphone or line input as a recording, in place of notes. Use it together with R.' },
        { name: 'F', text: 'The sequencers of the instrument start, stop and keep time with the song. Off, they run at their own tempo.' },
        { name: 'Vol and Pan', text: 'How loud the track is and where between left and right. Double-click for the usual value. Right-click to have it follow a line along the song.' },
        { name: '→ and ↓', text: 'How much of the track goes to an effect track, and how much it gets softer under another. They show once the song has them.' },
        { name: '▸ with a number', text: 'Shows the lines that knobs of this track follow, under it. Click a line for a new point, and drag points to move them.' },
        { name: 'Bin and ⋯', text: 'The bin deletes the track. ⋯ renames, colours, copies, moves, groups, ducks, freezes and analyses it.' },
      ],
    },
    {
      title: 'On a clip',
      entries: [
        { name: 'Ends', text: 'Drag one to make the clip longer or shorter. A clip that is set to repeat fills the length with rounds.' },
        { name: 'Number such as 2/3', text: 'The take that plays, of those there are. Click it to choose another, to combine parts of several, or to delete some.' },
        { name: 'Round handles', text: 'On a recording: drag one in from a top corner to fade it in or out.' },
        { name: 'Slanted grip', text: 'On a recording, in a bottom corner: stretches it to last longer or shorter at the same pitch.' },
      ],
    },
    {
      title: 'The mixer',
      entries: [
        { name: 'Master', text: 'The volume of the whole song. Double-click the fader for 100%. Analyse shows how loud each pitch of the song is.' },
        { name: 'Strips', text: 'One for each track: its fader with a meter, ON, M, S, pan, sends and instrument. Click the name to show the instrument.' },
      ],
    },
    toolGroup('launch', LAUNCH_SECTION, {
      stop: 'Stops every clip that was launched, at the moment chosen in Start.',
      back: 'Lets every track play its timeline again, from the moment chosen in Start.',
      when: 'When a clip or a scene begins after you press it, such as at the next bar.',
      pads: 'Lets the pads of a MIDI controller launch scenes and clips instead of playing drums. Shows when such a controller is connected.',
      says: 'What plays now.',
      put: 'Puts what you launched on the timeline as ordinary clips, after the last bar or over the bars it was played in.',
      make: 'Makes a scene of each section of the song. Shows when the song has sections.',
      scene: 'Adds an empty scene. A scene is a column: its ▶ launches all its clips together, and its ⋯ renames, colours, copies and deletes it.',
    }),
  ],
  keys: [
    {
      title: 'Clips',
      entries: [
        { keys: ['Enter'], does: 'Open the clip' },
        { keys: ['←', '→', '↑', '↓'], does: 'Move the selected clips along the grid, or to another track' },
        { keys: ['Shift+←', 'Shift+→'], does: 'Make them shorter or longer' },
        { keys: ['Ctrl+C', 'Ctrl+X', 'Ctrl+V'], does: 'Copy, cut and paste. They go where the mouse is, or else to the playhead' },
        { keys: ['Ctrl+Shift+V'], does: 'Paste linked copies, which change together' },
        { keys: ['Ctrl+D'], does: 'Duplicate right after' },
        { keys: ['Ctrl+Shift+D'], does: 'Duplicate as linked copies' },
        { keys: ['Ctrl+E'], does: 'Split at the playhead' },
        { keys: ['Ctrl+A'], does: 'Select all' },
        { keys: ['Del'], does: 'Remove; of a recording with takes, the take that plays' },
        { keys: ['Esc'], does: 'Select none, or give up a drag' },
      ],
    },
    {
      title: 'With the mouse',
      entries: [
        { keys: ['Shift+click'], does: 'Select all clips between, also across tracks' },
        { keys: ['Ctrl+click'], does: 'Add one clip to the selection, or take it away' },
        { keys: ['Ctrl+drag'], does: 'Copy clips, or a section' },
        { keys: ['Shift+drag'], does: 'On the edge of a recording: stretch it at the same pitch' },
        OFF_GRID,
        ZOOMING,
      ],
    },
    {
      title: 'Tracks, on a name or its dots',
      entries: [
        { keys: ['Ctrl+C', 'Ctrl+X', 'Ctrl+V'], does: 'Copy, cut and paste the whole track' },
        { keys: ['Ctrl+D'], does: 'Duplicate the track' },
        { keys: ['Del'], does: 'Delete the track' },
        { keys: ['↑', '↓'], does: 'On the dots: move the track' },
        ...OTHER_INSTRUMENTS,
      ],
    },
    {
      title: 'Bar numbers and the loop',
      entries: [
        { keys: ['←', '→'], does: 'Move the playhead by a beat' },
        { keys: ['Page Up', 'Page Down'], does: 'Move it a bar on, or a bar back' },
        { keys: ['Home'], does: 'Go to the start' },
        { keys: ['Enter'], does: 'On the loop, or on a mark of tempo, bar length or key: open its menu' },
        { keys: ['Del'], does: 'Remove that loop or mark' },
      ],
    },
    {
      title: 'Sections',
      entries: [
        { keys: ['Enter'], does: 'Open the menu of the section' },
        { keys: ['Alt+←', 'Alt+→'], does: 'Move the section with all that is in it' },
        { keys: ['←', '→'], does: 'On its end: move the end by a bar' },
        { keys: ['Ctrl+D'], does: 'Copy the section right after it' },
        { keys: ['Del'], does: 'Remove the name; the bars stay' },
      ],
    },
    {
      title: 'Lines of knobs',
      entries: [
        { keys: ['←', '→', '↑', '↓'], does: 'Move the selected points' },
        { keys: ['Ctrl+A'], does: 'Select all points' },
        { keys: ['Ctrl+C', 'Ctrl+V'], does: 'Copy the line, or paste one' },
        { keys: ['Del'], does: 'Remove the selected points' },
        { keys: ['Esc'], does: 'Select none' },
      ],
    },
    TAKE_KEYS,
    {
      title: 'The grid of clips to launch',
      entries: [
        { keys: ['←', '→', '↑', '↓'], does: 'Go to another place' },
        { keys: ['Enter'], does: 'Launch the clip' },
        { keys: ['E'], does: 'Open the clip' },
        { keys: ['Ctrl+C', 'Ctrl+X', 'Ctrl+V', 'Ctrl+D'], does: 'Copy, cut, paste and duplicate; with Shift, paste and duplicate make linked copies' },
        { keys: ['Del'], does: 'Remove the clip' },
      ],
    },
    PLAYING,
    EVERYWHERE,
  ],
};
