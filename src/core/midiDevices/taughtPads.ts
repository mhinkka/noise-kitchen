// The pads of a device the app does not know, as the user taught them by striking each in order. Pure rules; ui/padPlaces.ts keeps them.
import { isNoteOn, midiChannel, type MidiData } from '../midiMessage';

/** What a pad sends: a note on a channel, from 1 to 16. */
export interface TaughtPad { ch: number; note: number }

/** The most pads that can be taught: a grid of eight by eight. */
export const MAX_TAUGHT = 64;

/** The pads with one more, if the message strikes one that is not among them yet. Otherwise the same list. */
export function withStruckPad(pads: readonly TaughtPad[], d: MidiData): readonly TaughtPad[] {
  // Pads are told apart by their notes alone, as what they play is chosen by note where they are not taught
  if (!isNoteOn(d) || pads.length >= MAX_TAUGHT || pads.some(p => p.note === d[1])) return pads;
  return [...pads, { ch: midiChannel(d), note: d[1] }];
}

const inRange = (x: unknown, low: number, high: number) => Number.isInteger(x) && (x as number) >= low && (x as number) <= high;

/** Pads read back from storage, or undefined if there are none. */
export function tidyTaught(x: unknown): readonly TaughtPad[] | undefined {
  if (!Array.isArray(x)) return undefined;
  const pads = (x as Partial<TaughtPad>[]).filter(p => inRange(p?.ch, 1, 16) && inRange(p?.note, 0, 127)).map(({ ch, note }) => ({ ch: ch!, note: note! }));
  const once = pads.filter((p, i) => pads.findIndex(q => q.note === p.note) === i).slice(0, MAX_TAUGHT);
  return once.length ? once : undefined;
}
