// The song's time: how beats turn into time, with tempo and loop, and the steps in a stretch of it.
// Of core/song.ts it imports only types: the sequencer modules use it, and core/song.ts reaches the registry that lists
// those modules, so importing that from here would be a circular import.
import { barAt, barsBetween, type Bars } from './bars';
import type { Song } from './song';
import { swung, type Swing } from './swing';

/** The part of a song that says how fast it goes: the tempo it starts at, the changes after that, in order, and how it swings. */
export type Tempo = Pick<Song, 'bpm' | 'tempos' | 'swing'>;

/** The last beat a song can reach. */
export const MAX_BEAT = 100_000;

/** The tempo at a beat. A change counts from its own beat on. */
export function tempoAt({ bpm, tempos }: Tempo, beat: number): number {
  let now = bpm;
  for (const t of tempos ?? []) { if (t.beat > beat) break; now = t.bpm; }
  return now;
}

/** The beat of the next tempo change after a beat, or Infinity. */
const nextChange = ({ tempos }: Tempo, beat: number) => tempos?.find(t => t.beat > beat)?.beat ?? Infinity;

/** How long the song takes from one beat to another, in seconds. */
export function secondsBetween(t: Tempo, from: number, to: number): number {
  // One walk along the changes, as a stretched recording has hundreds
  const { tempos = [] } = t;
  let sum = 0, at = from, now = t.bpm;
  for (const c of tempos) {
    if (c.beat >= to) break;
    if (c.beat > at) { sum += (c.beat - at) * 60 / now; at = c.beat; }
    now = c.bpm;
  }
  return at < to ? sum + (to - at) * 60 / now : sum;
}

/** How many beats go by in some seconds from a beat on. */
export function beatsIn(t: Tempo, from: number, seconds: number): number {
  if (!(seconds > 0)) return 0;
  let at = from, left = seconds, now = t.bpm;
  for (const c of t.tempos ?? []) {
    if (c.beat > at) {
      const needs = (c.beat - at) * 60 / now;
      if (needs >= left) break;
      left -= needs;
      at = c.beat;
    }
    now = c.bpm;
  }
  return at + left * now / 60 - from;
}

/** How many beats go by in some seconds up to a beat: how long before it something started. */
export function beatsBack(t: Tempo, to: number, seconds: number): number {
  let at = to;
  for (let left = seconds; left > 0;) {
    const start = t.tempos?.filter(x => x.beat < at).pop()?.beat ?? -Infinity, spb = 60 / tempoAt(t, Number.isFinite(start) ? start : -1);
    const needs = (at - start) * spb;
    if (needs >= left) return to - at + left / spb;
    left -= needs;
    at = start;
  }
  return to - at;
}

/**
 * A stretch of the song in one unbroken run, from beat `from` up to but not including beat `to`.
 * time: when it starts, on the audio clock; spb: seconds per beat. jump: the song did not arrive here by
 * playing on, but by starting, looping back or being moved. swing: how the notes in it swing, if they do.
 */
export interface Span { from: number; to: number; time: number; spb: number; jump: boolean; swing?: Swing }

/** Where playing goes on from: at audio time `time` the song is at `beat`. */
export interface Cursor { beat: number; time: number; jump: boolean }

/**
 * The stretches of the song that play from the cursor until audio time `until`, and where to go on from
 * then. Reaching the loop's end goes back to its start; a song past the loop's end plays on. A tempo change starts a new
 * stretch, as each has one speed.
 */
export function nextSpans(c: Cursor, until: number, tempo: Tempo, loop?: Song['loop']): { spans: Span[]; cursor: Cursor } {
  const spans: Span[] = [], swing = tempo.swing && { swing: tempo.swing };
  let { beat, time, jump } = c;
  while (time < until) {
    const spb = 60 / tempoAt(tempo, beat), to = beat + (until - time) / spb;
    const back = loop && beat < loop.end ? loop.end : Infinity, stop = Math.min(back, nextChange(tempo, beat));
    if (to < stop) {
      spans.push({ from: beat, to, time, spb, jump, ...swing });
      return { spans, cursor: { beat: to, time: until, jump: false } };
    }
    spans.push({ from: beat, to: stop, time, spb, jump, ...swing });
    time += (stop - beat) * spb;
    jump = stop === back;
    beat = jump ? loop!.start : stop;
  }
  return { spans, cursor: { beat, time, jump } };
}

/** When a beat of the span comes, on the audio clock: for the playhead and for counting. What is played there may come later (see playTimeOf). */
export const timeOf = (s: Span, beat: number) => s.time + (beat - s.from) * s.spb;

/** When what is written at a beat of the span plays, on the audio clock: as the song swings. */
export const playTimeOf = (s: Span, beat: number) => timeOf(s, swung(beat, s.swing));

/** Which of the spans, given in order, plays at audio time t: the last to have started, or else the first. */
export function spanAt(spans: readonly Span[], t: number): number {
  let i = 0;
  while (i + 1 < spans.length && spans[i + 1].time <= t) i++;
  return i;
}

/** The beat playing at audio time t, given spans in order: before the first one, its start. Undefined without spans. */
export function beatAt(spans: readonly Span[], t: number): number | undefined {
  const s: Span | undefined = spans[spanAt(spans, t)];
  return s && Math.min(s.to, s.from + Math.max(0, t - s.time) / s.spb);
}

/** A place in the song as bar and beat, both counted from 1, such as "3.2". */
export function barBeat(beat: number, bars: Bars) {
  const { index, start } = barAt(bars, beat);
  return `${index + 1}.${Math.floor(Math.max(0, beat + 1e-6 - start)) + 1}`; // a hair short of a beat is that beat
}

/**
 * Where a song is, for showing beside its length: as barBeat, but at its very end the last beat, which is where it stopped. The end is also the start
 * of a bar that the song does not have. end: the end of its last bar, if it has one.
 */
export const placeInSong = (beat: number, bars: Bars, end?: number) => barBeat(end && Math.abs(beat - end) < 1e-6 ? end - 1e-3 : beat, bars);

/** A step of an even grid: its number counted from the start of the song, when it plays, and how long it lasts. */
export interface GridStep { n: number; t: number; dur: number }

/** The beats of the bars that start in the span: when each plays, and whether it is the first of its bar. A bar of 3½ beats ends with half a one. */
export function barBeatsIn(s: Span, bars: Bars): { t: number; first: boolean }[] {
  const out: { t: number; first: boolean }[] = [];
  for (const { start, end } of barsBetween(bars, s.from, s.to)) {
    for (let i = 0; start + i < end - 1e-6; i++) {
      const beat = start + i;
      if (beat >= s.from && beat < s.to) out.push({ t: timeOf(s, beat), first: i === 0 });
    }
  }
  return out;
}

/** Steps finer than this many to the beat are pulses to count rather than notes, and last equally long also in a song that swings. */
const PULSES = 8;

/** The steps of a grid of `perBeat` steps to the beat that start in the span. They swing with the song. */
export function stepsIn(s: Span, perBeat: number): GridStep[] {
  const out: GridStep[] = [];
  for (let n = Math.ceil(s.from * perBeat); n < s.to * perBeat; n++) {
    const t = playTimeOf(s, n / perBeat);
    out.push({ n, t, dur: s.swing && perBeat <= PULSES ? playTimeOf(s, (n + 1) / perBeat) - t : s.spb / perBeat });
  }
  return out;
}
