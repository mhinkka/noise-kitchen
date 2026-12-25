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

/**
 * A recording that must be made ahead of playing: stretched to the song's tempo, transposed, or turned round. map: from its time to the time it plays at,
 * in seconds; secs: how long it is then. of: how long the recording is as it was; part: which seconds of it, turned round if it is, are made, if not all;
 * the map counts from there, and `late` tells how long after the first sound of the whole the part plays. key: the same for the same sound.
 */
export interface Fitted { key: string; sample: string; map: TimeMap; secs: number; of: number; late: number; part?: Stretch; semis?: number; back?: boolean }
/** Some seconds of a recording. */
export interface Stretch { from: number; to: number }
/** The sample a key is of: ids have no spaces. */
export const sampleOfKey = (key: string) => key.split(' ', 1)[0];

const tidy = (secs: number) => Math.round(secs * 1e6) / 1e6;

/** From how long on only the part of a recording that a clip plays is transposed or turned round, and in what steps the part is taken, in seconds: so trimming seldom needs another. */
const LONG = 60, PART_STEP = 15;

/** The part of a long recording to make for a clip whose first sound is at a beat, or undefined for all of it. */
function partFor(c: Pick<Clip, 'start' | 'length' | 'loop'>, t: Tempo, anchor: number, take: AudioTake): Stretch | undefined {
  if (c.loop || take.secs <= LONG || !(take.semis || take.back)) return undefined;
  const pace = paceOf(t, take), into = secondsBetween(pace, anchor, Math.max(anchor, c.start)), out = secondsBetween(pace, anchor, c.start + c.length);
  // A little more at both ends, for going over into the next piece
  const from = Math.max(0, Math.floor((into - 0.1) / PART_STEP) * PART_STEP), to = Math.min(take.secs, Math.ceil((out + 0.1) / PART_STEP) * PART_STEP);
  return to > from && to - from < take.secs ? { from, to } : undefined;
}

/** What must be made for a clip, or for a round of it, whose first sound is at a beat of the song. */
export const fittedFor = (c: Pick<Clip, 'start' | 'length' | 'loop'>, t: Tempo, anchor: number, take: AudioTake) => fittedAt(t, anchor, take, partFor(c, t, anchor, take));

/** How a recording is made whose first sound is at a beat of the song, or only a part of it, or undefined if it plays as it is: with its own speed, or at the tempo it has. */
export function fittedAt(t: Tempo, first: number, take: Pick<AudioTake, 'sample' | 'secs' | 'bpm' | 'semis' | 'back'>, part?: Stretch): Fitted | undefined {
  const { semis, back, secs: of } = take, changed = !!(semis || back), length = part ? part.to - part.from : of;
  const how = { sample: take.sample, of, ...(part ? { part } : {}), ...(semis ? { semis } : {}), ...(back ? { back } : {}) };
  const key = (map: TimeMap) => [take.sample, ...map.map(p => p.join('>')), ...(semis ? [`${semis}st`] : []), ...(back ? ['back'] : []), ...(part ? [`from${part.from}`] : [])].join(' ');
  if (!take.bpm) {
    if (!changed) return undefined;
    const map = [[0, 0], [tidy(length), tidy(length)]] as const;
    return { ...how, key: key(map), map, secs: map[1][1], late: part?.from ?? 0 };
  }
  const perSec = take.bpm / 60, anchor = first + (part?.from ?? 0) * perSec, end = anchor + length * perSec;
  const beats = [anchor, ...(t.tempos ?? []).map(x => x.beat).filter(b => b > anchor && b < end), end];
  const map = beats.map(b => [tidy((b - anchor) / perSec), tidy(secondsBetween(t, anchor, b))] as const);
  if (!changed && map.every(([from, to]) => Math.abs(from - to) < 1e-4)) return undefined;
  return { ...how, key: key(map), map, secs: map[map.length - 1][1], late: part ? secondsBetween(t, first, anchor) : 0 };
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
