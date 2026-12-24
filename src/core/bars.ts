// The bars of a song: where each starts and how long it is, as a song can change its bar length along the way. Everything that counts bars asks
// here, and never divides beats by the bar length itself. Of core/song.ts it imports only types, for the reason given in core/songTime.ts.
import type { Song } from './song';

/** The part of a song that says how long its bars are: the length it starts with, in quarter notes, and the changes after that, in order. */
export type Bars = Pick<Song, 'beatsPerBar' | 'meters'>;

/** One bar, in beats. index: which it is, from 0; length: how long such a bar is. It ends sooner than that where a change comes before its end. */
export interface Bar { index: number; start: number; end: number; length: number }

/** Bars of one length in a row: the beat they start at, which of the song's bars the first is, and how long each is. */
interface Run { beat: number; first: number; length: number }

/** Slack for comparing beats, which adding leaves crumbs on. */
const HAIR = 1e-6;

/** Only the part of a song that Bars has, for those that keep it. */
export const barsOf = ({ beatsPerBar, meters }: Bars): Bars => ({ beatsPerBar, ...(meters ? { meters } : {}) });

const known = new WeakMap<object, { own: number; runs: Run[] }>();

/** The runs of a song. A change starts a new bar wherever it is, so the bar before it may be cut short. */
function runsOf({ beatsPerBar: own, meters }: Bars): readonly Run[] {
  if (!meters?.length) return [{ beat: 0, first: 0, length: own }];
  const had = known.get(meters);
  if (had?.own === own) return had.runs;
  const runs: Run[] = [{ beat: 0, first: 0, length: own }];
  for (const m of meters) {
    const last = runs[runs.length - 1];
    runs.push({ beat: m.beat, first: last.first + Math.ceil((m.beat - last.beat) / last.length - HAIR), length: m.beatsPerBar });
  }
  known.set(meters, { own, runs });
  return runs;
}

/** The last of the runs that passes a test, of those that pass it one after another from the first. */
function lastRun(runs: readonly Run[], has: (r: Run) => boolean): number {
  let i = 0;
  while (i + 1 < runs.length && has(runs[i + 1])) i++;
  return i;
}

/** The bar a beat is in. A hair short of a bar line counts as on it. */
export function barAt(b: Bars, beat: number): Bar {
  const runs = runsOf(b), i = lastRun(runs, r => r.beat <= beat + HAIR), { beat: from, first, length } = runs[i];
  const n = Math.floor((beat - from) / length + HAIR), start = from + n * length;
  return { index: first + n, start, end: Math.min(start + length, runs[i + 1]?.beat ?? Infinity), length };
}

/** The bars of one length in a row that a beat is among: where they start and end, and how long each is. */
export function runAt(b: Bars, beat: number): { from: number; to: number; length: number } {
  const runs = runsOf(b), i = lastRun(runs, r => r.beat <= beat + HAIR);
  return { from: runs[i].beat, to: runs[i + 1]?.beat ?? Infinity, length: runs[i].length };
}

/** The bar with a number, counted from 0. */
export function barOf(b: Bars, index: number): Bar {
  const runs = runsOf(b), i = lastRun(runs, r => r.first <= index), { beat, first, length } = runs[i], start = beat + (index - first) * length;
  return { index, start, end: Math.min(start + length, runs[i + 1]?.beat ?? Infinity), length };
}

/** The bar line nearest to a beat. */
export function nearestBar(b: Bars, beat: number): number {
  const { start, end } = barAt(b, beat);
  return beat - start < end - beat ? start : end;
}

/** The first bar line that does not come before a beat. */
export function barLineFrom(b: Bars, beat: number): number {
  const { start, end } = barAt(b, beat);
  return beat - start <= HAIR ? start : end;
}

/** The beat of a bar counted from 1, as users and Claude count them, with decimals for a part of it: 3.5 is halfway through the third. */
export function beatOfBar(b: Bars, bar: number): number {
  if (!b.meters) return (bar - 1) * b.beatsPerBar;
  const index = Math.floor(bar - 1 + HAIR), { start, end } = barOf(b, index);
  return start + Math.max(0, bar - 1 - index) * (end - start);
}

/** The other way round: the number of the bar a beat is in, counted from 1, with decimals for how far in it is. */
export function barOfBeat(b: Bars, beat: number): number {
  if (!b.meters) return beat / b.beatsPerBar + 1;
  const { index, start, end } = barAt(b, beat);
  return index + 1 + Math.max(0, beat - start) / (end - start);
}

/** The beat that is some bars after another, as far into its bar as that one is. */
export const barsAfter = (b: Bars, beat: number, bars: number): number => (b.meters ? beatOfBar(b, barOfBeat(b, beat) + bars) : beat + bars * b.beatsPerBar);

/** The beat a bar before another, but not before the song: from there, what rings on is heard. */
export const barEarlier = (b: Bars, beat: number): number => Math.max(0, beat - barAt(b, Math.max(0, beat - 1e-3)).length);

/** The number of the bar that starts at a beat, or nearest to it, as the ruler shows it: counted from 1. */
export const barNumberAt = (b: Bars, beat: number): number => barAt(b, nearestBar(b, beat)).index + 1;

/** The bars that have a part of a stretch of beats, in order. */
export function barsBetween(b: Bars, from: number, to: number): Bar[] {
  const out: Bar[] = [];
  for (let bar = barAt(b, from); bar.start < to - HAIR; bar = barOf(b, bar.index + 1)) out.push(bar);
  return out;
}

/** Bars of one length in a row, up to a beat: where they start and end, and how long each is. For drawing their lines. */
export const barRuns = (b: Bars, until: number): { from: number; to: number; length: number }[] =>
  runsOf(b).map((r, i, all) => ({ from: r.beat, to: Math.min(until, all[i + 1]?.beat ?? until), length: r.length })).filter(r => r.to > r.from);

/** Changes of the bar length in order, one to a beat, without those that change nothing: the same length again, where a bar starts anyway. */
export function tidyMeters(own: number, meters: readonly { beat: number; beatsPerBar: number }[]): { beat: number; beatsPerBar: number }[] {
  const byBeat = new Map(meters.map(m => [m.beat, m.beatsPerBar])), out: { beat: number; beatsPerBar: number }[] = [];
  for (const [beat, beatsPerBar] of [...byBeat].sort((a, b) => a[0] - b[0])) {
    const last = out[out.length - 1] ?? { beat: 0, beatsPerBar: own }, bars = (beat - last.beat) / last.beatsPerBar;
    if (beat > HAIR && (beatsPerBar !== last.beatsPerBar || Math.abs(bars - Math.round(bars)) > HAIR)) out.push({ beat, beatsPerBar });
  }
  return out;
}
