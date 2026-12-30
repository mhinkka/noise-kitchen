// Which drum each pad of a MIDI controller plays, where the user has chosen (Patch.drums.pads). A pad is known by its place, counted from 0, and not by the
// note it sends, so that a layout works with any controller: the device says which note is which place (MidiDevice.padNotes). Pure rules; decision 170.
import { withLayout } from './drumLayout';
import { drumName } from './rollRows';
import { pitchName } from './scales';
import type { DrumLayout, Patch } from './types';

/** What was chosen for the pads: a drum, or null for silence, by the pad's place. A pad that is missing plays the note it sends. */
export type Pads = NonNullable<DrumLayout['pads']>;

/** The drum a pad plays, or null for none. place: where it is, or −1 if the device does not say; note: what it sends. */
export const drumOfPad = (pads: Pads | undefined, place: number, note: number): number | null => {
  const chosen = pads?.[place];
  return chosen === undefined ? note : chosen;
};

/** What a pad plays, in words. plays: from drumOfPad; kit: whether it plays a drum kit, and not notes of the instrument on show; name: what its drums are called. */
export const padPlays = (plays: number | null, kit: boolean, name = drumName): string => (plays === null ? 'No drum' : kit ? name(plays) : pitchName(plays));

/** The places of the pads that play a drum. notes: what each pad of the device sends. */
export const padsOf = (pads: Pads | undefined, drum: number, notes: readonly number[]): number[] =>
  notes.flatMap((note, place) => (drumOfPad(pads, place, note) === drum ? [place] : []));

/** The drums that some pad plays, from the lowest up. notes: what each pad of the device sends. */
export const drumsOnPads = (pads: Pads | undefined, notes: readonly number[]): number[] =>
  [...new Set(notes.map((note, place) => drumOfPad(pads, place, note)).filter(d => d !== null))].sort((a, b) => a - b);

/** These drums on the pads from the first on, the lowest drum first, and silence on the pads left over. Drums beyond the last pad get none. */
export function layOnPads(drums: readonly number[], count: number): Pads {
  const sorted = [...drums].sort((a, b) => a - b);
  return Object.fromEntries(Array.from({ length: count }, (_, place) => [place, sorted[place] ?? null]));
}

/**
 * A drum put on a pad. It leaves the pad it was on, which takes the drum that had this one, so that a move loses no drum its pad. also: it stays
 * where it was as well. notes: what each pad of the device sends.
 */
export function putOnPad(pads: Pads | undefined, place: number, drum: number, notes: readonly number[], also = false): Pads {
  const out: Pads = { ...pads };
  if (!also) {
    const had = drumOfPad(pads, place, notes[place]), [first, ...more] = padsOf(pads, drum, notes).filter(p => p !== place);
    if (first !== undefined) out[first] = had === drum ? null : had;
    for (const p of more) out[p] = null;
  }
  out[place] = drum;
  return out;
}

/** A drum taken off every pad, which then are silent. */
export const takeOffPads = (pads: Pads | undefined, drum: number, notes: readonly number[]): Pads =>
  ({ ...pads, ...Object.fromEntries(padsOf(pads, drum, notes).map(p => [p, null])) });

/** The instrument with these pads, or without any chosen: each then plays what it sends. */
export const withPads = (p: Patch, pads?: Pads): Patch => withLayout(p, { pads });
