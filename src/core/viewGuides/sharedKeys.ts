// Shortcuts that several views have, written once.
import type { KeyEntry, KeyGroup } from './types';

/** Those that work in every view. */
export const EVERYWHERE: KeyGroup = {
  title: 'In every view',
  entries: [
    { keys: ['Space'], does: 'Play or stop the song' },
    { keys: ['Ctrl+Z'], does: 'Undo' },
    { keys: ['Ctrl+Y', 'Ctrl+Shift+Z'], does: 'Redo' },
    { keys: ['Ctrl+S'], does: 'Save the song in this browser' },
    { keys: ['Ctrl+Shift+S'], does: 'Save the instrument on show in this browser' },
    { keys: ['Ctrl+Enter'], does: 'Capture what you just played, while Start automatically is on in the menu beside Record' },
    { keys: ['?'], does: 'Open the guide of the view that has the keyboard' },
  ],
};

/** Playing notes, wherever an armed track or KEYS takes them. */
export const PLAYING: KeyGroup = {
  title: 'Play notes, on a track with R on or an instrument with KEYS',
  entries: [
    { keys: ['A', 'S', 'D', 'F', 'G', 'H', 'J', 'K', 'L', ';', '\''], does: 'The white keys of a piano, from C up' },
    { keys: ['W', 'E', 'T', 'Y', 'U', 'O', 'P'], does: 'The black keys' },
    { keys: ['Z', 'X'], does: 'An octave down, or up' },
  ],
};

/** Going through the instruments of the track on show. */
export const OTHER_INSTRUMENTS: readonly KeyEntry[] = [
  { keys: [',', '.'], does: 'Give the track on show the previous or the next instrument of the same category' },
  { keys: ['Shift+,', 'Shift+.'], does: 'Go to the previous or the next category of instruments' },
];

/** Zooming a view that has a zoom of its own. */
export const ZOOMING: KeyEntry = { keys: ['Ctrl+mouse wheel'], does: 'Zoom in and out around the mouse' };
/** Leaving the grid. */
export const OFF_GRID: KeyEntry = { keys: ['Alt+drag'], does: 'Move or resize freely, without the grid of Snap' };

/** The rows of the takes, which the tracks and both editors show. */
export const TAKE_KEYS: KeyGroup = {
  title: 'In the rows of takes',
  entries: [
    { keys: ['Tab', 'Enter'], does: 'Go to the next piece of a take, and have it play' },
    { keys: ['Shift+drag'], does: 'Select a part of a take without having it play' },
    { keys: ['Ctrl+C', 'Ctrl+X', 'Ctrl+V'], does: 'Copy, cut or paste a part of one take' },
    { keys: ['Del'], does: 'Delete the selected part from that take only' },
    { keys: ['←', '→'], does: 'Move a border of the selected part, once Tab has reached it' },
    { keys: ['Esc'], does: 'Select nothing' },
  ],
};
