// The parts of a recording of music that can be written as notes: its drums, each kind only where the pattern of the bars shows that it is one, and its
// bass line. drumsHeard.ts and bassHeard.ts find them; here is what is made of that, and what is said of what was left out. See decision 160.
import { bassOf, PARTS } from './bassHeard';
import type { BeatFound } from './beats';
import type { MusicCourse } from './course';
import { drumsIn, drumsOn, type DrumHit, type DrumKind } from './drumsHeard';
import type { MusicHeard, WayHeard } from './musicHeard';
import { oneChannel } from './spectrogram';

/** The parts that can be written. */
export type PartKind = 'drums' | 'bass';
/** A note heard at a time of a recording. at, secs: when and how long, in seconds; vel: how hard, 0 to 1. */
export interface HeardNote { at: number; secs: number; pitch: number; vel: number }

/** The drums as they are told apart in the end: whether a hi-hat is open or closed is a matter of the hit. */
export type DrumRow = 'kick' | 'snare' | 'hat';
export const DRUM_ROWS: Record<DrumRow, string> = { kick: 'kick', snare: 'snare or clap', hat: 'hi-hat' };
/** The notes that play them, as in General MIDI and in KIT. */
const DRUM_NOTES: Record<DrumKind, number> = { kick: 36, snare: 38, closed: 42, open: 46 };
const rowOf = (d: DrumKind): DrumRow => (d === 'kick' || d === 'snare' ? d : 'hat');

/** One drum of a recording. sure: whether it is one, as it comes back with the bars; pattern: in what share of the bars it is struck, for each sixteenth of one. */
export interface DrumRowHeard { row: DrumRow; hits: DrumHit[]; sure: boolean; pattern: number[] }
/** The drums heard: those found at all, the kick first. notes: of the sure ones only. */
export interface DrumPart { rows: DrumRowHeard[]; notes: HeardNote[] }
/** The bass line heard; no notes where nothing in the lows is clear enough. */
export interface BassPart { notes: HeardNote[] }

/** The fewest hits of a drum, or notes of a bass, that count as a part, and what share of the hits must come back in the bars around. */
const FEWEST = 8, COMES_BACK = 0.6, FEWEST_BASS = 4;
/** How far a hit that comes back may be off, in beats. */
const OFF = 0.12;
/** How long a drum is written, in seconds: the drum itself says how long it rings. */
const TAP = 0.1;

/** Finding the hits, as a job for a worker, and what comes of it: also what is unsure, as the beat has its say later. */
export interface DrumsJob { drums: true; channels: readonly Float32Array[]; rate: number }
export interface DrumsFound { hits: DrumHit[] }
/** Does that job. */
export const drumsFound = ({ channels, rate }: DrumsJob, progress?: (done: number) => void): DrumsFound => ({ hits: drumsIn(oneChannel(channels), rate, progress) });

/** The way of counting that a clip plays a recording by: the one of its tempo, else the likeliest. */
export const wayAt = ({ ways }: MusicHeard, bpm?: number): WayHeard | undefined => ways.find(w => bpm !== undefined && Math.abs(w.beat.bpm / bpm - 1) < 0.02) ?? ways[0];

/** The drums, from the hits found and the beat. */
export function drumPart(hits: readonly DrumHit[], { at, perBar, first }: BeatFound): DrumPart {
  if (at.length < 2) return { rows: [], notes: [] };
  const kept = drumsOn(hits, at, perBar), last = at.length - 2, slots = perBar * PARTS, bars = Math.max(1, (at.length - first) / perBar);
  /** Where a time is, in beats from the first found. */
  const beatAt = (t: number) => { let i = 0; while (i < last && at[i + 1] <= t) i++; return i + (t - at[i]) / (at[i + 1] - at[i]); };
  const rows = (Object.keys(DRUM_ROWS) as DrumRow[]).flatMap((row): DrumRowHeard[] => {
    const own = kept.filter(h => rowOf(h.drum) === row);
    if (!own.length) return [];
    const places = own.map(h => beatAt(h.at)), pattern = Array<number>(slots).fill(0);
    const back = places.filter(p => [-2, -1, 1, 2].filter(b => places.some(q => Math.abs(q - p - b * perBar) < OFF)).length >= 2).length;
    for (const p of places) pattern[(((Math.round((p - first) * PARTS)) % slots) + slots) % slots] += 1 / bars;
    return [{ row, hits: own, sure: own.length >= FEWEST && back >= own.length * COMES_BACK, pattern: pattern.map(v => Math.min(1, v)) }];
  });
  const notes = rows.flatMap(r => (r.sure ? r.hits : [])).map(h => ({ at: h.at, secs: TAP, pitch: DRUM_NOTES[h.drum], vel: h.vel })).sort((a, b) => a.at - b.at);
  return { rows, notes };
}

/** The bass line. */
export function bassPart(course: MusicCourse, beat: BeatFound): BassPart {
  const notes = bassOf(course, beat);
  return { notes: notes.length >= FEWEST_BASS ? notes : [] };
}
