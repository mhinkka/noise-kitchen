// The parts of a recording of music that can be written as notes: its drums, each kind only where the pattern of the bars shows that it is one, and its
// bass line. drumsHeard.ts and bassHeard.ts find them; here is what is made of that, and what is said of what was left out. See decision 160.
import { bassOf } from './bassHeard';
import { PARTS } from './beatSlots';
import type { BeatFound } from './beats';
import type { MusicCourse } from './course';
import { drumsIn, drumsOn, levelOf, type DrumHit, type DrumKind } from './drumsHeard';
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

/** The fewest hits of a drum, or notes of a bass, that count as a part, what share of the hits must come back in the bars around, and from what share on those that do are a part without the others. */
const FEWEST = 8, COMES_BACK = 0.6, WITHOUT_STRAYS = 0.5, FEWEST_BASS = 4;
/** In a passage where the kicks or snares are no louder than so much of the usual, something else is taken for them, such as a voice before the drums begin. Hi-hats there count only if so many of them come back. How long such a passage is at least, in bars before or after a hit, and in hits. */
const FAINT = 0.45, STEADY = 0.85, AROUND = 1.5, FEW = 3;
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

/** The bars around a hit in which it is looked for again; and those for a drum whose figure takes two bars, as where a song is counted twice as fast, with what share of its hits must come back so. */
const AROUND_IT = [-2, -1, 1, 2], EVERY_OTHER = [-4, -2, 2, 4], IN_PAIRS = 0.7;

/** A hit with its place, in beats. */
interface Placed { hit: DrumHit; at: number }

/** The hits without those of passages in which no drums play, but only something that is taken for them. near: how far a passage reaches around a hit, in beats. */
function drumsPlayed(all: readonly Placed[], near: number, comesBack: (at: number, places: readonly number[]) => boolean): DrumHit[] {
  const row = (r: DrumRow) => all.filter(p => rowOf(p.hit.drum) === r), loud = (some: readonly Placed[]) => levelOf(some.map(p => p.hit.vel), 0.8);
  const around = (some: readonly Placed[], at: number) => some.filter(p => Math.abs(p.at - at) <= near);
  const faint: Placed[] = [], full: Placed[] = [], hats = row('hat'), places = hats.map(p => p.at);
  for (const r of ['kick', 'snare'] as const) {
    const own = row(r), usual = loud(own) * FAINT;
    // Either side of it: the last ones before the drums begin have loud ones after them
    const weakAt = (at: number) => [-1, 1].some(side => { const some = around(own, at).filter(q => (q.at - at) * side >= 0); return some.length >= FEW && loud(some) <= usual; });
    for (const p of own) (p.hit.vel <= usual && weakAt(p.at) ? faint : full).push(p);
  }
  const kept = hats.filter(p => {
    const off = (some: readonly Placed[]) => Math.min(near, ...some.map(q => Math.abs(q.at - p.at)));
    if (off(faint) >= off(full)) return true;
    // What is heard together with a faint one is that itself
    if (off(faint) < OFF) return false;
    const by = around(hats, p.at);
    return by.filter(q => comesBack(q.at, places)).length >= by.length * STEADY;
  });
  return [...full, ...kept].sort((a, b) => a.at - b.at).map(p => p.hit);
}

/** The drums, from the hits found and the beat. */
export function drumPart(hits: readonly DrumHit[], { at, perBar, first }: BeatFound): DrumPart {
  if (at.length < 2) return { rows: [], notes: [] };
  const kept = drumsOn(hits, at, perBar), last = at.length - 2, slots = perBar * PARTS, bars = Math.max(1, (at.length - first) / perBar);
  /** Where a time is, in beats from the first found. */
  const beatAt = (t: number) => { let i = 0; while (i < last && at[i + 1] <= t) i++; return i + (t - at[i]) / (at[i + 1] - at[i]); };
  /** Whether a hit at a place comes back in the bars around, among those at places. */
  const comesBack = (p: number, places: readonly number[], bars = AROUND_IT) => bars.filter(b => places.some(q => Math.abs(q - p - b * perBar) < OFF)).length >= 2;
  const played = drumsPlayed(kept.map(hit => ({ hit, at: beatAt(hit.at) })), perBar * AROUND, comesBack);
  const rows = (Object.keys(DRUM_ROWS) as DrumRow[]).flatMap((row): DrumRowHeard[] => {
    let own = played.filter(h => rowOf(h.drum) === row), places = own.map(h => beatAt(h.at));
    if (!own.length) return [];
    const shareOf = (some: readonly boolean[]) => some.filter(Boolean).length / some.length, next = places.map(p => comesBack(p, places)), pairs = places.map(p => comesBack(p, places, EVERY_OTHER));
    const back = shareOf(pairs) >= Math.max(IN_PAIRS, shareOf(next)) ? pairs : next, share = shareOf(back), strays = share >= WITHOUT_STRAYS && share < COMES_BACK;
    if (strays) { own = own.filter((_, i) => back[i]); places = places.filter((_, i) => back[i]); }
    const pattern = Array<number>(slots).fill(0);
    for (const p of places) pattern[(((Math.round((p - first) * PARTS)) % slots) + slots) % slots] += 1 / bars;
    return [{ row, hits: own, sure: own.length >= FEWEST && share >= WITHOUT_STRAYS, pattern: pattern.map(v => Math.min(1, v)) }];
  });
  const notes = rows.flatMap(r => (r.sure ? r.hits : [])).map(h => ({ at: h.at, secs: TAP, pitch: DRUM_NOTES[h.drum], vel: h.vel })).sort((a, b) => a.at - b.at);
  return { rows, notes };
}

/** The bass line. */
export function bassPart(course: MusicCourse, beat: BeatFound): BassPart {
  const notes = bassOf(course, beat);
  return { notes: notes.length >= FEWEST_BASS ? notes : [] };
}
