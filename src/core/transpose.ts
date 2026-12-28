// What every sequencer with pitches of its own has to move them all at once: a knob, a jack, and a button that lets the note of the track do it
// (audio/transposer.ts plays it, ui/transposeKnobs.tsx shows it). See decision 199.
import { param, port, toggle } from './params';
import type { ModuleState, ModType } from './types';

/** The MIDI note that leaves a pattern as written: C4, which is 0 V on every pitch jack. */
export const AS_WRITTEN = 60;

/** The jack that moves the pattern. */
export const TRANSPOSE_JACK = 'offs';

/** The parameter of the Note button. */
export const TRACK_NOTE = 'track';

/** The knob and the button of such a sequencer. */
export const transposeParams = () => [
  param('trans', 'Transpose', -24, 24, 0, { step: 1, fmt: v => `${v > 0 ? '+' : ''}${v} st` }),
  toggle(TRACK_NOTE, 'Track note', 1, { noauto: true }),
];

/** The input of such a sequencer. */
export const transposePort = () => port(TRANSPOSE_JACK, 'Transp', 'cv');

/** What the knob and the button do, for the module's documentation. out: the output they move, if the module has others beside it. */
export const transposeDocs = (out?: string) => ({
  trans: `Moves ${out ?? 'the whole pattern'} up or down, in semitones.`,
  track: `Lets the notes of the track, and the keys you hold, move ${out ?? 'the pattern'}. A note at C4 plays it as written, one at D4 two semitones higher. It stays there until the next note. Of a chord the lowest note counts. Switch it off where a cable from KEYS or TRACK IN moves the pitch already.`,
});

/** What the input does. out: see transposeDocs. */
export const transposeJackDoc = (out?: string) =>
  `Moves ${out ?? 'the pattern'} by a voltage, 1 volt per octave: patch V/Oct of KEYS, TRACK IN or another sequencer into it. It adds to the Transpose knob, and moves a note that sounds already.`;

/** The Note button of a saved module that has none, as it was made before there was one: off, so that it plays in the key it did. */
export const withoutTrackNote = (type: ModType, params: Record<string, number>): Record<string, number> => (getsTransposed(type) && params.track === undefined ? { ...params, track: 0 } : params);

/** The module types that have the knob and the button. */
const TRANSPOSED: readonly ModType[] = ['seq', 'seq3', 'turing'];
const getsTransposed = (type: ModType) => TRANSPOSED.includes(type);

/** Whether the notes of its track move a module's pattern, where they run it. */
export const movedByNotes = (m: ModuleState) => m.params.track >= 0.5 && 'trans' in m.params;
