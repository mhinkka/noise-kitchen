import { describe, expect, it } from 'vitest';
import { MAX_SUGGESTIONS, suggestionsAfter, suggestionsFor } from '../../../src/core/ai/suggestions';
import type { UiState } from '../../../src/core/ai/uiState';

const UI: UiState = {
  song: { name: 'Tune', tracks: 3, bars: 8, bpm: 120, beatsPerBar: 4, barChanges: 0 },
  transport: { playing: false, position: '1.1', loop: null, armed: null, countingIn: false },
  view: { shown: 'split', mixer: false }, track: { id: 't1', name: 'Bass', instrument: 'Acid bass', subPatch: [] },
  selectedModules: [], pianoRoll: null, dialog: null, palettes: { modules: true, instruments: false },
  audio: 'on', midiInputs: [], settings: { theme: 'mixed', recordKnobs: false, punchIn: false, metronome: true, followPlayhead: true, linesFollow: true, recordSnap: 'off' },
  recentActions: [], recentMessages: [],
};

describe('what the panel suggests asking', () => {
  it('starts with what fits the screen', () => {
    expect(suggestionsFor({ ...UI, audio: 'waiting', selectedModules: [{ id: 'vcf1', name: 'VCF' }] }).slice(0, 2))
      .toEqual(['Why can’t I hear anything?', 'What does VCF do, and how do I use it?']);
    expect(suggestionsFor({ ...UI, pianoRoll: { track: 'Bass', at: '1.1' } })[0]).toBe('Suggest chords that fit the notes of this clip');
  });

  it('offers drums to a song of one track, and a melody to an empty one', () => {
    expect(suggestionsFor({ ...UI, song: { ...UI.song, tracks: 1, bars: 0 } }).slice(0, 2))
      .toEqual(['Add a drum track that fits this song', 'Write a short melody for “Acid bass”']);
  });

  it('goes on from an answer by whether it changed the song', () => {
    expect(suggestionsAfter(UI, true)).toEqual(['Explain what you changed and why', 'Measure the mix and balance it', 'Suggest what this song needs next']);
    expect(suggestionsAfter(UI, false)).toEqual(['Suggest what this song needs next', 'Explain that more simply']);
  });

  it('always gives a few, never more than it shows, and never the same twice', () => {
    const all = suggestionsFor({ ...UI, audio: 'waiting', selectedModules: [{ id: 'a', name: 'A' }], pianoRoll: { track: 'B', at: '1.1' }, song: { ...UI.song, tracks: 1, bars: 0 } });
    expect(all).toHaveLength(MAX_SUGGESTIONS);
    const plain = suggestionsFor({ ...UI, track: { ...UI.track, instrument: '' } });
    expect(plain).toEqual(['Balance the levels of my tracks', 'Make a new bass sound from scratch, and explain each step', 'How do I record from my MIDI keyboard?']);
  });
});
