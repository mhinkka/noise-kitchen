// What the assistant's panel suggests asking, free of cost: in an empty conversation, chosen from what the user sees (a module selected, a
// song of one track, sound that waits for a click), to fill the field with; and after an answer that offered no next steps of its own. They
// never ask by themselves, as every question costs. See phase 6 of docs/ai-plan.md and decision 72.
import { MAX_NEXT } from './nextSteps';
import type { UiState } from './uiState';

/** At most this many suggestions are shown. */
export const MAX_SUGGESTIONS = 4;

/** Questions that fit what the user sees now, the most fitting first. */
export function suggestionsFor(ui: UiState): string[] {
  const inst = ui.track.instrument.trim(), sel = ui.selectedModules[0]?.name;
  const out = [
    ui.audio === 'waiting' && 'Why can’t I hear anything?',
    (sel === 'SAMPLER' || sel === 'MULTI') && (sel === 'MULTI' ? 'What are these samples, and are they in tune?' : 'What is this sample?'),
    sel && `What does ${sel} do, and how do I use it?`,
    ui.pianoRoll?.recording && 'What is in this recording, and where could I cut it?',
    ui.pianoRoll && !ui.pianoRoll.recording && 'Suggest chords that fit the notes of this clip',
    ui.song.tracks === 1 && 'Add a drum track that fits this song',
    ui.song.bars === 0 && `Write a short melody for “${inst || 'this instrument'}”`,
    ui.view.mixer || ui.song.tracks >= 3 ? 'Balance the levels of my tracks' : false,
    inst && `Make “${inst}” sound warmer`,
    'Make a new bass sound from scratch, and explain each step',
    'How do I record from my MIDI keyboard?',
  ];
  return [...new Set(out.filter((x): x is string => !!x))].slice(0, MAX_SUGGESTIONS);
}

/** What to go on with after an answer that offered nothing itself (it should: core/ai/nextSteps.ts). changed: whether it changed the song. */
export function suggestionsAfter(ui: UiState, changed: boolean): string[] {
  const out = [
    changed && 'Explain what you changed and why',
    changed && ui.song.tracks >= 3 && 'Measure the mix and balance it',
    'Suggest what this song needs next',
    !changed && 'Explain that more simply',
  ];
  return out.filter((x): x is string => !!x).slice(0, MAX_NEXT);
}
