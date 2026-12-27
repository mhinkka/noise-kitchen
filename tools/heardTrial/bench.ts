// The rules of the bench of what the app hears in a recording: which part of an example song is played to it, what is true there, and how much of that was
// found. main.ts renders the songs and shows the table.
import { heardIn, type MusicHeard } from '../../src/core/analysis/musicHeard';
import { musicCourse } from '../../src/core/analysis/course';
import { barAt, barsBetween } from '../../src/core/bars';
import { CHORDS } from '../../src/core/chords';
import { chordAt } from '../../src/core/chords';
import { SCALES, keyAt, type SongKey } from '../../src/core/scales';
import type { Song } from '../../src/core/song';
import { beatsIn, secondsBetween, tempoAt } from '../../src/core/songTime';

/** How long a part is, in seconds, and what is cut from its start, so that it does not begin on a beat. */
const LONG = 30, CUT = 0.37;
/** What is true of a part. bars: when they begin; chords: from when on, none for a song without a chord row. Times are in seconds from its start. */
export interface Truth { name: string; from: number; to: number; bpm: number; perBar: number; bars: number[]; key?: SongKey; chords: { at: number; root: number; minor: boolean; none: boolean }[] }

/** The busiest part of a song, and what is true there. */
export function truthOf(name: string, s: Song): Truth {
  const end = Math.max(...s.tracks.flatMap(t => t.clips.map(c => c.start + c.length))), starts = barsBetween(s, 0, end).map(b => b.start);
  const notes = s.tracks.map(t => t.clips.flatMap(c => (c.notes ?? []).flatMap(n => { const out: number[] = [], round = c.loop ?? c.length; for (let b = n.start; b < c.length; b += round) out.push(c.start + b); return out; })));
  let from = 0, most = -1;
  for (const b of starts) {
    const to = b + beatsIn(s, b, LONG);
    if (to > end && b > 0) break;
    const count = notes.reduce((v, all) => v + Math.min(120, all.filter(n => n >= b && n < to).length), 0);
    if (count > most) { most = count; from = b; }
  }
  const to = Math.min(end, from + beatsIn(s, from, LONG)), at = (beat: number) => secondsBetween(s, from, beat) - CUT, middle = (from + to) / 2;
  const inside = (s.chords ?? []).filter(c => c.beat > from && c.beat < to), first = chordAt(s.chords, from);
  return { name, from, to, bpm: tempoAt(s, middle), perBar: barAt(s, middle).length, bars: barsBetween(s, from, to).map(b => at(b.start)), key: keyAt(s, middle),
    chords: [...(first ? [{ ...first, beat: from }] : []), ...inside].map(c => ({ at: at(c.beat), root: c.root, minor: CHORDS[c.kind].notes.includes(3), none: c.kind === 'none' })) };
}

/** A row of the table: what was true, what was found, and what of it counts as right. chords: the share of the time with the right root and major or minor; undefined where the song names none. */
export interface Row { name: string; heard: MusicHeard; bpm: string; tempo: boolean; double: boolean; bars: boolean; key: boolean; relative: boolean; chords?: number; ms: number }

const NAMES = 'C C♯ D E♭ E F F♯ G A♭ A B♭ B'.split(' ');
export const keyText = (k?: SongKey) => (k ? `${NAMES[k.root]} ${k.scale}` : '–');
/** Whether two keys are the same, or one the relative of the other: their notes are mostly the same. */
const isMinor = (k: SongKey) => SCALES[k.scale].minor;
const major = (k: SongKey) => (k.root + (isMinor(k) ? 3 : 0)) % 12;

/** Listens to a part, and compares. channels: its sound, from its start on. */
export function rowOf(truth: Truth, channels: readonly Float32Array[], rate: number): Row {
  const cut = Math.round(CUT * rate), x = Float32Array.from({ length: channels[0].length - cut }, (_, i) => channels.reduce((v, c) => v + c[i + cut], 0) / channels.length), t0 = performance.now();
  const heard = heardIn(musicCourse(x, rate)), ms = performance.now() - t0, f = heard.ways[0], near = (a: number, b: number) => Math.abs(a / b - 1) < 0.02;
  const right = !!f && near(f.beat.bpm, truth.bpm), double = !!f && (near(f.beat.bpm, truth.bpm * 2) || near(f.beat.bpm, truth.bpm / 2));
  const lines = f ? f.beat.at.filter((_, i) => i >= f.beat.first && (i - f.beat.first) % f.beat.perBar === 0) : [], hits = lines.filter(t => truth.bars.some(b => Math.abs(b - t) < 0.07)).length;
  let count = 0, good = 0;
  for (let t = 0.2; t < x.length / rate - 0.2; t += 0.1) {
    const is = truth.chords.filter(c => c.at <= t + 0.02).pop(), found = f?.harmony.chords.filter(c => c.at <= t).pop();
    if (!is || is.none) continue;
    count++;
    if (found && found.root === is.root && CHORDS[found.kind].notes.includes(3) === is.minor) good++;
  }
  const key = f?.harmony.keys[0]?.key;
  return { name: truth.name, heard, bpm: f ? f.beat.bpm.toFixed(1) : '–', tempo: right, double, bars: hits > lines.length * 0.7, ms, chords: count > 20 ? good / count : undefined,
    key: !!key && !!truth.key && key.root === truth.key.root && isMinor(key) === isMinor(truth.key), relative: !!key && !!truth.key && major(key) === major(truth.key) };
}
