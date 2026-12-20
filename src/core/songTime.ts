// The song's time: how beats turn into time, with tempo and loop, and the steps in a stretch of it.
// It imports only types: the sequencer modules use it, and core/song.ts reaches the registry that lists
// those modules, so importing that from here would be a circular import.
import type { Song } from './song';

/**
 * A stretch of the song in one unbroken run, from beat `from` up to but not including beat `to`.
 * time: when it starts, on the audio clock; spb: seconds per beat. jump: the song did not arrive here by
 * playing on, but by starting, looping back or being moved.
 */
export interface Span { from: number; to: number; time: number; spb: number; jump: boolean }

/** Where playing goes on from: at audio time `time` the song is at `beat`. */
export interface Cursor { beat: number; time: number; jump: boolean }

/**
 * The stretches of the song that play from the cursor until audio time `until`, and where to go on from
 * then. Reaching the loop's end goes back to its start; a song past the loop's end plays on.
 */
export function nextSpans(c: Cursor, until: number, bpm: number, loop?: Song['loop']): { spans: Span[]; cursor: Cursor } {
  const spb = 60 / bpm, spans: Span[] = [];
  let { beat, time, jump } = c;
  while (time < until) {
    const to = beat + (until - time) / spb;
    if (!loop || beat >= loop.end || to < loop.end) {
      spans.push({ from: beat, to, time, spb, jump });
      return { spans, cursor: { beat: to, time: until, jump: false } };
    }
    spans.push({ from: beat, to: loop.end, time, spb, jump });
    time += (loop.end - beat) * spb;
    beat = loop.start;
    jump = true;
  }
  return { spans, cursor: { beat, time, jump } };
}

/** When a beat of the span plays, on the audio clock. */
export const timeOf = (s: Span, beat: number) => s.time + (beat - s.from) * s.spb;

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
export function barBeat(beat: number, beatsPerBar: number) {
  const b = Math.floor(beat + 1e-6); // a hair short of a beat is that beat
  return `${Math.floor(b / beatsPerBar) + 1}.${(b % beatsPerBar) + 1}`;
}

/** A step of an even grid: its number counted from the start of the song, when it plays, and how long it lasts. */
export interface GridStep { n: number; t: number; dur: number }

/** The steps of a grid of `perBeat` steps to the beat that start in the span. */
export function stepsIn(s: Span, perBeat: number): GridStep[] {
  const out: GridStep[] = [];
  for (let n = Math.ceil(s.from * perBeat); n < s.to * perBeat; n++) {
    out.push({ n, t: timeOf(s, n / perBeat), dur: s.spb / perBeat });
  }
  return out;
}
