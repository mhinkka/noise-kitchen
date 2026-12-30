// What the piano roll and the drum editor have in common, as they are one editor with two faces: most of its toolbar, its strips and its keys.
import type { ToolId } from '../toolbars';
import { OFF_GRID, ZOOMING } from './sharedKeys';
import type { GuideGroup, KeyEntry, KeyGroup } from './types';

/** The tools that do the same in both. */
export const NOTE_TOOLS = {
  close: 'Goes back to what was there before, the instrument or only the tracks (Esc).',
  clip: 'The track of the clip.',
  play: 'Plays the chosen beats, or the clip if none are chosen, and records what you play into it. The third button is the loop: with it on, they go round until you stop. For a clip of the launch grid, one button launches it.',
  others: 'Lets you hear only this track.',
  takes: 'Shows the takes of the clip under the notes, to choose between them or combine parts, and makes a new one as a copy or empty.',
  says: 'How many notes are selected, and what they are.',
  link: 'Shows for a clip with linked copies: what you change here changes in all of them. It can be unlinked there.',
  velocity: 'How hard the selected notes are played.',
  quantize: 'Moves the starts of the selected notes, or of all, to the grid of Snap (Q).',
  humanize: 'Varies the timing and velocity of the selected notes, or of all, a little, so that they sound less mechanical.',
  zoom: 'Shows less or more of the clip. Two fingers do the same on a touch screen.',
} satisfies Partial<Record<ToolId<'roll'>, string>>;

/** What lies around the notes. */
export const AROUND_NOTES: GuideGroup = {
  title: 'Around the notes',
  entries: [
    { name: 'Bar numbers', text: 'Drag along them to choose beats, which are also the loop of the song. Drag the chosen beats to move them, with the selected notes in them. Double-click them to select their notes. Right-click them to copy, paste or delete.' },
    { name: 'Strip under the notes', text: 'Shows what is chosen in Lane. Drag across it to paint. With notes selected, painting velocity changes only those.' },
    { name: 'Line of a knob', text: 'Shows there when a knob is chosen in Lane. Click to add a point, drag points or the line between them, and drag a box over points to select them. Clear removes what the knob does under this clip. Right-click for more.' },
    { name: 'Rows of takes', text: 'Show under the notes once Takes shows them. Drag along a take to have that part play.' },
  ],
};

/** The keys for notes. */
export const noteKeys = (up: string, more: readonly KeyEntry[] = []): KeyGroup => ({
  title: 'Notes',
  entries: [
    { keys: ['←', '→'], does: 'With none selected, choose a note; then move the selected ones along the grid' },
    { keys: ['Alt+←', 'Alt+→'], does: 'Choose the previous or the next note' },
    { keys: ['↑', '↓'], does: up },
    ...more,
    { keys: ['Shift+←', 'Shift+→'], does: 'Make the selected notes shorter or longer' },
    { keys: ['Ctrl+C', 'Ctrl+X', 'Ctrl+V'], does: 'Copy, cut and paste. With none selected, Copy takes the notes in the chosen beats' },
    { keys: ['Ctrl+D'], does: 'Duplicate right after' },
    { keys: ['Ctrl+A'], does: 'Select all notes' },
    { keys: ['Q'], does: 'Quantize the selected notes, or all' },
    { keys: ['Del'], does: 'Remove the selected notes' },
    { keys: ['Esc'], does: 'Select none; again, close the editor' },
  ],
});

/** Playing and choosing beats. */
export const BEAT_KEYS: KeyGroup = {
  title: 'Playing and choosing beats',
  entries: [
    { keys: ['Space'], does: 'With the mouse over the notes, play from the line at the mouse, or stop' },
    { keys: ['Shift+Space'], does: 'Play the chosen beats, or the clip' },
    { keys: ['R'], does: 'Choose the beats of the selected notes, or the whole clip' },
  ],
};

/** Writing step by step. */
export const STEP_KEYS: KeyGroup = {
  title: 'While Step is on',
  entries: [
    { keys: ['→'], does: 'Leave a rest, or make the note longer while you hold it' },
    { keys: ['←'], does: 'Go a step back' },
    { keys: ['Backspace'], does: 'Go a step back and remove what is there' },
    { keys: ['Esc'], does: 'Stop writing steps' },
  ],
};

/** What the mouse does with a key held. */
export const NOTE_MOUSE: readonly KeyEntry[] = [
  { keys: ['Shift+click', 'Ctrl+click'], does: 'Add a note to the selection, or take it away' },
  { keys: ['Shift+drag', 'Ctrl+drag'], does: 'Over an empty place: select the notes in a box' },
  { keys: ['Ctrl+drag'], does: 'On a note: copy the selected notes' },
  OFF_GRID,
  ZOOMING,
];
