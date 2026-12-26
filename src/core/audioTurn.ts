// Transposing a recording and playing it backwards. Both are settings of the clip, and the stored sample stays as it is: core/madeTake.ts makes the
// sound ahead of playing. A recording played backwards is measured from its other end, so that everything that asks how far into it a beat lies
// goes by the rules it has. Pure rules. See decision 128.
import type { AudioTake } from './audioClips';
import { paceOf, turnedPaces } from './audioTime';
import type { Clip } from './song';
import { beatsBack, beatsIn, secondsBetween, type Tempo } from './songTime';
import { startingAt } from './takeChoices';
import { firstSound } from './takeRounds';

/** The furthest a recording can be transposed, in semitones up or down. */
export const MAX_SEMIS = 12;

/** Semitones within the limits, in hundredths. */
export const tidySemis = (semis: number) => Math.round(Math.min(MAX_SEMIS, Math.max(-MAX_SEMIS, semis)) * 100) / 100 || 0;

/** A clip whose recording sounds so many semitones higher than it was recorded, as long as before; 0 for as it was. Clips of notes stay as they are. */
export function withSemis(c: Clip, to: number): Clip {
  const semis = tidySemis(to);
  if (!c.audio || semis === (c.audio.semis ?? 0)) return c;
  const { semis: _was, ...audio } = c.audio;
  return { ...c, audio: semis ? { ...audio, semis } : audio };
}

/**
 * A clip that plays backwards, or forwards again: the same stretch of sound in the same place, and any silence before it comes after it. Fades
 * stay at their ends of the clip. Of a recording made over a loop only the round that plays is left, as rounds are told by their time from the front.
 */
export function withBack(c: Clip, back: boolean, t: Tempo): Clip {
  if (!c.audio || back === !!c.audio.back) return c;
  const first = firstSound(t, c.start, c.audio), pace = paceOf(t, c.audio, first), ends = c.start + (c.loop ? Math.min(c.loop, c.length) : c.length);
  // As long as the recording goes on after the clip it now has begun before it; where it ended before, it begins later
  const over = c.audio.secs - secondsBetween(pace, first, ends) + secondsBetween(pace, ends, first);
  const { paces } = c.audio, lasts = beatsIn(pace, first, c.audio.secs);
  const at = paces ? ends - first - lasts : over > 0 ? -beatsBack(pace, c.start, over) : beatsIn(pace, c.start, -over);
  const { rounds: _rounds, back: _was, paces: _paces, ...audio } = startingAt(c.audio, Math.round(at * 1e6) / 1e6 || 0);
  return { ...c, audio: { ...audio, ...(paces ? { paces: turnedPaces(paces, c.audio.secs) } : {}), ...(back ? { back: true } : {}) } };
}

/** Semitones as people write them: “+3”, “−0.5”. */
export const semisText = (semis: number) => `${semis > 0 ? '+' : semis < 0 ? '−' : ''}${Math.abs(semis)}`;

/** How a recording differs from the way it was recorded, in short, for a mark on its clip; empty if it does not. */
export const takeMarks = (a: Pick<AudioTake, 'bpm' | 'paces' | 'semis' | 'back' | 'bends'>): string =>
  [...(a.back ? ['◀'] : []), ...(a.semis ? [`${semisText(a.semis)} st`] : []), ...(a.bends ? ['pitch painted'] : []), ...(a.bpm ? [`${Math.round(a.bpm)} bpm`] : []), ...(a.paces ? ['in time'] : [])].join(' · ');
