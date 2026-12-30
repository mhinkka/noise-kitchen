// Recording one note of an instrument for a drum of KIT: which note to begin with, how long it is held, what is kept of the sound, and what the sample is called. Pure rules.
// The note is played by audio/drumRecorder.ts. See decision 235.
import { sameCategory } from './categories';
import { kitIn } from './kitSounds';
import { pitchName } from './scales';
import { textHash } from './textHash';
import type { Patch } from './types';

/** The category of the samples made. */
export const DRUM_CATEGORY = 'Drum sounds';
/** The notes offered, from C1 to C7. */
export const LOWEST_MADE = 24, HIGHEST_MADE = 96;
/** The notes to begin with: C2 for drums, C4 for others. */
const DRUM_NOTE = 36, NOTE = 60;
/** How long the note is held, in seconds: a hit for drums, and long enough to know a tone by for others. */
const HIT = 0.25, TONE = 0.5;
/** What is this much softer than the loudest is silence, and what is softer than the second in any case. */
const SILENCE = 1e-3, NOTHING = 1e-4;

const isDrum = (category?: string) => !!category && sameCategory(category, 'Drums & percussion');

/** The note to begin with for a drum. An instrument that is a kit itself plays that very drum. */
export const firstNote = (instrument: Patch, category: string | undefined, drum: number): number => (kitIn(instrument) ? drum : isDrum(category) ? DRUM_NOTE : NOTE);

/** How long the note is held, in seconds. */
export const heldFor = (category?: string): number => (isDrum(category) ? HIT : TONE);

/** The sample's name: the instrument's and the note. */
export const madeName = (instrument: string, pitch: number): string => `${instrument} ${pitchName(pitch)}`;

/** The sample's id, which is the same for the same instrument and note, so that none is kept twice. Its name and description do not matter. */
export const madeId = ({ modules, cables }: Patch, pitch: number, held: number): string => {
  const text = JSON.stringify([modules, cables, pitch, held]);
  return `smp-made-${textHash(text)}${textHash(text, 2)}`;
};

/** What is kept of a sound: from where it begins to where it has died away. to is its end, where it had not. peak: how high it goes. null if nothing sounds. */
export function soundingPart(channels: readonly Float32Array[]): { from: number; to: number; peak: number } | null {
  const length = channels[0]?.length ?? 0, loud = (i: number) => channels.reduce((m, c) => Math.max(m, Math.abs(c[i])), 0);
  let peak = 0, from = 0, to = length;
  for (let i = 0; i < length; i++) peak = Math.max(peak, loud(i));
  if (peak < NOTHING) return null;
  while (loud(from) < NOTHING) from++;
  while (loud(to - 1) < SILENCE * peak) to--;
  return { from, to, peak };
}
