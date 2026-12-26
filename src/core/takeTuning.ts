// Putting a recording in tune: every note that its melody has (analysis/melody.ts) is bent to the nearest note of the song's key or chord, or of the
// keyboard. What comes of it is an ordinary painted pitch (takeLines.ts), which can be seen, painted over and cleared. Only the middle of a note is
// moved to its place, so that vibrato and slides within it stay as they were sung. Pure rules. See decision 140.
import type { Melody, MelodyNote } from './analysis/melody';
import { isAudioClip, type AudioClip } from './audioClips';
import { alongWith, roundsOf, settledLine, withLineOver, type Round } from './clipPainting';
import { wrap } from './params';
import { nearestOf } from './quantize';
import { putClip, type Song } from './song';
import { songNotesAt } from './songNotes';
import { alikeLines, lineValue, type TakeLine, type TakePoint } from './takeLines';
import { placedClips } from './timeline';

/** What notes are bent to: those of the song's key, those of its chord there (or else the key), or any of the keyboard. */
export type TuneTo = 'key' | 'chords' | 'semitones';
/** All of them, in the order they are offered. */
export const TUNE_TO: readonly TuneTo[] = ['key', 'chords', 'semitones'];
/** How to do it. strength: how much of the way each note goes, 0 to 1. */
export interface TuneHow { to: TuneTo; strength: number }

/** What the song has for it: without a key or chords only the notes of the keyboard are left. */
export const tuneChoices = (s: Song): TuneTo[] => TUNE_TO.filter(to => to === 'semitones' || (to === 'key' ? !!(s.key || s.keys?.length) : !!s.chords?.some(c => c.kind !== 'none')));

/** How long the pitch takes to go from one note's bend to that of the next, at each side, in seconds; and the pause from which it goes back to none in between. */
const RAMP = 0.03, PAUSE = 0.12;
/** What nobody hears a pitch change by, in semitones. */
const UNHEARD = 0.02;
const ALL = Array.from({ length: 12 }, (_, i) => i);

/** A stretch of a recording, in seconds of it. */
interface Stretch { low: number; high: number }
const stretchOf = (r: Round): Stretch => { const [low, high] = [r.secsAt(r.from), r.secsAt(r.to)].sort((a, b) => a - b); return { low, high }; };
const within = (n: MelodyNote, { low, high }: Stretch) => n.at < high && n.at + n.secs > low;
/** The round of a clip that counts: the first that sounds, as all play the same. */
const firstRound = (c: AudioClip, s: Song): Round | undefined => roundsOf(c, s, c.start, c.start + (c.loop ?? c.length))[0];

/** How far each note within a stretch is from where it belongs, in semitones: what to add to it. r: tells where in the song a moment lies. */
function wanted(c: AudioClip, r: Round, { low, high }: Stretch, { notes, tuning }: Melody, s: Song, to: TuneTo): { note: MelodyNote; by: number }[] {
  const semis = c.audio.semis ?? 0;
  // What all of it is off by together is left out of choosing the notes, so that no two of them go opposite ways
  const off = (tuning ?? 0) + semis, all = off - Math.round(off);
  return notes.filter(n => n.sure && within(n, { low, high })).map(note => {
    const beat = r.beatAt(Math.min(high - 1e-6, Math.max(low + 1e-6, note.at + note.secs / 2)));
    const heard = note.sung + semis, there = to === 'semitones' ? ALL : songNotesAt(s, beat, to) ?? ALL;
    return { note, by: nearestOf(there.map(n => wrap(n, 12)), heard - all) - heard };
  });
}

/** The line that bends some notes: level along each, and going over to the next. */
function lineFor(notes: readonly { note: MelodyNote; by: number }[]): TakePoint[] {
  const out: TakePoint[] = [];
  notes.forEach(({ note: { at, secs }, by }, i) => {
    const last = notes[i - 1], end = last ? last.note.at + last.note.secs : -Infinity;
    if (at - end >= PAUSE) {
      if (last) out.push([end, last.by], [end + RAMP, 0]);
      out.push([Math.max(0, at - RAMP), 0], [at, by]);
    } else out.push([end - Math.min(RAMP, last.note.secs / 4), last.by], [Math.max(end, at) + Math.min(RAMP, secs / 4), by]);
  });
  const last = notes[notes.length - 1];
  if (last) out.push([last.note.at + last.note.secs, last.by], [last.note.at + last.note.secs + RAMP, 0]);
  return out;
}

/** What tuning did. notes: how many were weighed; off: how far they were from their places on average, in semitones; same: nothing had to change; unheard: recordings whose notes could not be followed; late: some play what lies beyond what was listened to. */
export interface Tuned { song: Song; notes: number; off: number; same: boolean; unheard: number; late: boolean }

/** The song with some recordings put in tune, over what was painted where they play. melody: that of a sample, if one could be followed. */
export function tuned(s: Song, ids: readonly string[], melody: (sample: string) => Melody | null | undefined, { to, strength }: TuneHow): Tuned {
  let song = s, notes = 0, off = 0, unheard = 0, late = false, same = true;
  for (const { trackId, clip: { id } } of placedClips(s, ids)) {
    const all = song.tracks.find(t => t.id === trackId)!.clips.filter(isAudioClip), c = all.find(x => x.id === id);
    if (!c) continue;
    const m = melody(c.audio.sample), r = firstRound(c, song);
    if (!m || !r) { unheard++; continue; }
    // What lies beyond what was listened to keeps what is painted there
    const { low, high: end } = stretchOf(r), high = Math.min(end, m.heard + RAMP), more = end > m.heard + 1;
    late ||= more;
    if (low >= m.heard) continue;
    // The parts of one that was split are weighed as one, so that the bend goes over a cut as if it were not there
    const parts = [c, ...alongWith(c, [...all].sort((p, q) => p.start - q.start), 'bends', song)].flatMap(x => firstRound(x, song) ?? []).map(stretchOf);
    const moves = wanted(c, r, { low: Math.min(...parts.map(p => p.low)), high: Math.max(...parts.map(p => p.high)) }, m, song, to), own = moves.filter(x => within(x.note, { low, high }));
    if (!moves.length) { if (!more) unheard++; continue; }
    notes += own.length;
    off += own.reduce((sum, x) => sum + Math.abs(x.by), 0);
    const line: TakeLine = lineFor(moves.map(x => ({ ...x, by: x.by * strength })));
    const over: TakePoint[] = [[low, lineValue(line, low)], ...line.filter(p => p[0] > low && p[0] < high), [high, lineValue(line, high, 'before')]];
    withLineOver(all, c, over, 'bends', song).forEach((x, i) => {
      if (x === all[i]) return;
      const done = settledLine(x, 'bends');
      if (alikeLines(done.audio.bends, all[i].audio.bends, 'bends', UNHEARD)) return;
      same = false;
      song = putClip(song, trackId, done);
    });
  }
  return { song, notes, off: notes ? off / notes : 0, same, unheard, late };
}
