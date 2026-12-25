// The time of a recording beside the song's. One with its own speed runs by the clock, whatever the tempo. One fitted to the tempo knows the
// tempo it was played at, and lasts as many beats at any other: its sound is stretched (core/stretch.ts). Whatever asks how far into a
// recording a beat lies measures by its pace, which is all that differs between the two. Pure rules. See decision 78.
import type { AudioTake } from './audioClips';
import type { Clip } from './song';
import { beatsBack, beatsIn, secondsBetween, tempoAt, type Tempo } from './songTime';
import { startingAt } from './takeChoices';
import type { TimeMap } from './stretch';

/** The tempos a recording can be fitted from, in beats a minute. */
export const MIN_TAKE_BPM = 3, MAX_TAKE_BPM = 1000;
/** How much slower and faster than it was played a recording can be fitted. Slower than half it falls apart; made shorter it gets rough, which the user accepts. */
export const MIN_SPEED = 0.5, MAX_SPEED = 8;
/** The same in words. */
export const SPEEDS_TEXT = 'from half to eight times its speed';

/** The tempo that beats are turned into seconds of the recording by: the song's, or its own if it is fitted. */
export const paceOf = (t: Tempo, take: Pick<AudioTake, 'bpm'>): Tempo => (take.bpm ? { bpm: take.bpm } : t);

/** A recording stretched to the song's tempo. map: from its time to the time it plays at, in seconds; secs: how long it is then. key: the same for the same sound. */
export interface Fitted { key: string; sample: string; map: TimeMap; secs: number }
/** The sample a key is of: ids have no spaces. */
export const sampleOfKey = (key: string) => key.split(' ', 1)[0];

const tidy = (secs: number) => Math.round(secs * 1e6) / 1e6;

/** How a recording is stretched whose first sound is at a beat of the song, or undefined if it plays as it is: with its own speed, or at the tempo it has. */
export function fittedAt(t: Tempo, anchor: number, take: Pick<AudioTake, 'sample' | 'secs' | 'bpm'>): Fitted | undefined {
  if (!take.bpm) return undefined;
  const perSec = take.bpm / 60, end = anchor + take.secs * perSec;
  const beats = [anchor, ...(t.tempos ?? []).map(x => x.beat).filter(b => b > anchor && b < end), end];
  const map = beats.map(b => [tidy((b - anchor) / perSec), tidy(secondsBetween(t, anchor, b))] as const);
  if (map.every(([from, to]) => Math.abs(from - to) < 1e-4)) return undefined;
  return { key: `${take.sample} ${map.map(p => p.join('>')).join(' ')}`, sample: take.sample, map, secs: map[map.length - 1][1] };
}

/** The stretch of its recording that a clip shows, or one round of a repeating clip: how long it is in seconds, and the beat where it begins. */
export function shownOf(c: Clip, t: Tempo): { from: number; secs: number } | undefined {
  if (!c.audio) return undefined;
  const pace = paceOf(t, c.audio), { at, rounds, secs } = c.audio, from = c.start + Math.max(0, at), end = c.start + (c.loop ? Math.min(c.loop, c.length) : c.length);
  const into = at < 0 ? secondsBetween(pace, c.start + at, c.start) : 0, all = rounds ? rounds.each : secs;
  const shown = Math.min(all - into, secondsBetween(pace, from, end));
  return shown > 0 ? { from, secs: shown } : undefined;
}

/** How fast a recording played at `bpm` goes in the song where a clip begins to play it: 1 as it was played. */
export const speedAt = (t: Tempo, from: number, bpm: number) => tempoAt(t, from) / bpm;

/**
 * A clip whose recording follows the song's tempo from now on, having been played at `bpm`; or, without that, keeps its own speed again. The
 * clip starts where it did, with the same sound, and goes on to the same place of the recording, which may be at another beat.
 */
export function withBpm(c: Clip, bpm: number | undefined, t: Tempo): Clip {
  if (!c.audio || c.audio.bpm === bpm) return c;
  const { bpm: _old, ...audio } = c.audio, take = { ...audio, ...(bpm ? { bpm } : {}) };
  const was = paceOf(t, c.audio), now = paceOf(t, take), begins = c.start + Math.max(0, audio.at);
  /** Where a beat from the start of the clip goes: with the sound that is there. */
  const place = (beat: number) => {
    const at = c.start + beat;
    return tidy(at <= begins ? beat : begins - c.start + beatsIn(now, begins, secondsBetween(was, begins, at)));
  };
  const at = audio.at < 0 ? tidy(-beatsBack(now, c.start, secondsBetween(was, c.start + audio.at, c.start))) : audio.at;
  const next = { ...c, audio: startingAt(take, at) };
  if (!c.loop) return { ...next, length: place(c.length) };
  const loop = place(c.loop);
  return { ...next, loop, length: tidy(loop * (c.length / c.loop)) };
}

/**
 * A recording stretched so that its start or end comes to a beat, at the pitch it has: it shows the same of the recording as before, and follows the
 * song's tempo from now on. The other end stays. It goes only from MIN_SPEED to MAX_SPEED, and is at least `min` beats long.
 */
export function stretchedTo(c: Clip, edge: 'start' | 'end', beat: number, t: Tempo, min: number): Clip {
  if (!c.audio) return c;
  const end = c.start + c.length, length = Math.max(min, edge === 'end' ? beat - c.start : end - Math.max(0, beat));
  // Only the sound is stretched, not the silence before it; of a repeating clip, one round
  const round = c.loop ?? c.length, head = Math.max(0, c.audio.at), begins = c.start + head, secs = secondsBetween(paceOf(t, c.audio), begins, c.start + round);
  if (secs <= 0 || Math.abs(length - c.length) < 1e-6) return c;
  const here = tempoAt(t, edge === 'end' ? begins : end - length + head), beats = round * (length / c.length) - head;
  const bpm = Math.min(MAX_TAKE_BPM, here / MIN_SPEED, Math.max(MIN_TAKE_BPM, here / MAX_SPEED, (beats * 60) / secs));
  const next = withBpm(c, bpm, t);
  return edge === 'end' ? next : { ...next, start: Math.max(0, tidy(end - next.length)) };
}
