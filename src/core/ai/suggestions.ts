// What the assistant's panel suggests asking while the conversation is empty, chosen from what the user sees: a module selected, a song of
// one track, sound that waits for a click. They fill the field for the user to send or change, and never ask by themselves, as every
// question costs. See phase 6 of docs/ai-plan.md.
import type { UiState } from './uiState';

/** At most this many suggestions are shown. */
export const MAX_SUGGESTIONS = 4;

/** Questions that fit what the user sees now, the most fitting first. */
export function suggestionsFor(ui: UiState): string[] {
  const inst = ui.track.instrument.trim(), sel = ui.selectedModules[0]?.name;
  const out = [
    ui.audio === 'waiting' && 'Why can’t I hear anything?',
    sel && `What does ${sel} do, and how do I use it?`,
    ui.pianoRoll && 'Suggest chords that fit the notes of this clip',
    ui.song.tracks === 1 && 'Add a drum track that fits this song',
    ui.song.bars === 0 && `Write a short melody for “${inst || 'this instrument'}”`,
    ui.view.mixer || ui.song.tracks >= 3 ? 'Balance the levels of my tracks' : false,
    inst && `Make “${inst}” sound warmer`,
    'Make a new bass sound from scratch, and explain each step',
    'How do I record from my MIDI keyboard?',
  ];
  return [...new Set(out.filter((x): x is string => !!x))].slice(0, MAX_SUGGESTIONS);
}
