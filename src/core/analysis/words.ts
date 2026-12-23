// What was measured of a sound, in words, for the Analyse window and for the assistant.
import { noteName } from '../params';
import type { Pitch } from './pitch';

/** A pitch as its nearest note and how it is out of tune: “E2, 14 cents flat”, “E2, in tune”. */
export function tuningText(note: number): string {
  const n = Math.round(note), cents = Math.round((note - n) * 100);
  return `${noteName(n - 60)}, ${cents ? `${Math.abs(cents)} ${Math.abs(cents) === 1 ? 'cent' : 'cents'} ${cents > 0 ? 'sharp' : 'flat'}` : 'in tune'}`;
}

/** The note a sound plays, with a warning where it is not sure. */
export function pitchWords(p: Pitch | null): string {
  if (!p) return 'No clear note';
  if (p.glide) return `Glides ${Math.abs(Math.round(p.glide))} semitones ${p.glide < 0 ? 'down' : 'up'}, to about ${noteName(Math.round(p.note) - 60)}`;
  return p.sure ? tuningText(p.note) : `Perhaps ${tuningText(p.note)}`;
}

/** A short time in words: “12 ms”, “1.35 s”. */
export const timeText = (secs: number) => (secs < 1 ? `${Math.round(secs * 1000)} ms` : `${secs.toFixed(2)} s`);
