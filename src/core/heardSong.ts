// Making a song fit a recording of music, from what was heard in it (core/analysis/musicHeard.ts): the recording is put on the bars, and the song gets its
// tempo, its bar length, its key and its chords, for as long as the recording lasts. Nothing of the recording itself changes. Pure rules. See decision 159.
import type { BeatFound } from './analysis/beats';
import type { WayHeard } from './analysis/musicHeard';
import { isAudioClip, type AudioClip } from './audioClips';
import { paceOf } from './audioTime';
import { barAt } from './bars';
import { chordAt, chordName, makeChord, transposeChord } from './chords';
import { putTimedChords, type TimedChord } from './chordTrack';
import { putMeter } from './meterEdits';
import { keyAt, type SongKey } from './scales';
import { putKey } from './songKey';
import { MIN_LENGTH, putClip, type Clip, type Song } from './song';
import { beatsBack, beatsIn, secondsBetween, tempoAt, type Tempo } from './songTime';
import { firstSound } from './takeRounds';
import { putTempo } from './tempo';
import { placedClips } from './timeline';

/** How far beats may stray from an even tempo and count as even, and how far a bar may lie from where the tempos written put it, in seconds. */
const EVEN = 0.045, NEAR = 0.02;
/** How much sound before the first bar is cut off rather than given a bar of its own, in beats: a file seldom starts right on the beat. */
const CUT = 0.3;
const HAIR = 1e-6;
const tidy = (x: number) => Math.round(x * 1e6) / 1e6;

/** What is taken from what was heard. key: the key to write, if any; chords: whether to write them. */
export interface HeardWish { way: WayHeard; key?: SongKey; chords: boolean }

/** Why a song cannot be made to fit a clip, in the user's words; undefined if it can. */
export function whyNotHeard(c: Clip): string | undefined {
  if (!isAudioClip(c)) return 'Only a recording can be listened to.';
  const { back, paces, rounds, follow } = c.audio;
  return back ? 'It plays backwards.' : paces ? 'It is stretched between its hits.' : rounds ? 'It was recorded over a loop, so it is on the beat already.' : follow ? 'It follows the chords of the song.'
    : c.loop ? 'It repeats: fit it to the tempo instead.' : undefined;
}

/** A tempo from a beat on. i: which of the beats heard; secs: when it is. */
interface Stretch { i: number; secs: number; bpm: number }

/** The tempos that keep a song with the beats from one of them on: one if they are even, or as few as put every bar where it was played. */
function stretches({ at, bpm, drift, perBar }: BeatFound, from: number): Stretch[] {
  if (drift < EVEN || at.length - from <= perBar) {
    const gap = 60 / bpm, start = at.reduce((v, t, i) => v + t - i * gap, 0) / at.length, whole = Math.round(bpm);
    // Most music made with a computer has a whole number for a tempo
    return [{ i: from, secs: start + from * gap, bpm: Math.abs(60 / whole - gap) * at.length < NEAR * 2 ? whole : tidy(bpm) }];
  }
  const out: Stretch[] = [];
  for (let i = from, secs = at[from]; i + perBar < at.length;) {
    let to = i + perBar;
    for (let next = to + perBar; next < at.length; next += perBar) {
      const gap = (at[next] - secs) / (next - i);
      let fits = true;
      for (let k = i + perBar; k < next && fits; k += perBar) fits = Math.abs(at[k] - secs - (k - i) * gap) <= NEAR;
      if (!fits) break;
      to = next;
    }
    out.push({ i, secs, bpm: (60 * (to - i)) / (at[to] - secs) });
    i = to;
    secs = at[to];
  }
  return out;
}

/** What a clip plays: seconds of its sample, and the beat where that begins. */
function windowOf(s: Song, c: AudioClip) {
  const first = firstSound(s, c.start, c.audio), pace = paceOf(s, c.audio, first), secs = (beat: number) => Math.min(c.audio.secs, Math.max(0, secondsBetween(pace, first, beat)));
  return { from: c.start > first ? secs(c.start) : 0, to: secs(c.start + c.length) };
}

/** From which second of its sample a clip plays. */
export function heardFrom(s: Song, clipId: string): number {
  const c = placedClips(s, [clipId])[0]?.clip;
  return c && isAudioClip(c) ? windowOf(s, c).from : 0;
}

/** Where the beats heard come to lie. */
export interface HeardPlace { song: Song; /** The beat of the song where the first whole bar of the recording begins, and which of the beats heard that is. */ bar: number; beat: number; /** How many tempo changes there are within it. */ changes: number; bpm: number }

/** The song made to fit a recording; undefined if it cannot be. Other clips stay on their beats. What the song had after the recording goes on there as it was. */
export function withHeard(s: Song, clipId: string, { way: { beat, harmony }, key, chords }: HeardWish): HeardPlace | undefined {
  const place = placedClips(s, [clipId])[0], c = place?.clip;
  if (!c || !isAudioClip(c) || whyNotHeard(c)) return undefined;
  // Alone in the song, the recording gives it its tempo from the very start
  const { perBar } = beat, only = s.tracks.every(t => t.clips.every(x => x.id === clipId));
  const win = windowOf(s, c), began = only ? Math.floor(c.start / perBar + HAIR) * perBar : barAt(s, c.start).start, from0 = only ? 0 : began, soon = (CUT * 60) / beat.bpm;
  let d = beat.first;
  while (d + perBar < beat.at.length && beat.at[d] < win.from - soon) d += perBar;
  const parts = stretches(beat, d), [{ secs: down, bpm }] = parts, back = ((down - win.from) * bpm) / 60;
  let bar = began;
  while (bar - back < began - CUT) bar += perBar;
  const start = tidy(Math.max(began, bar - back)), from = start === began ? Math.max(win.from, down - ((bar - start) * 60) / bpm) : win.from;
  const last = parts.reduce((a, b) => (b.secs < win.to ? b : a)), stops = bar + last.i - d + ((win.to - last.secs) * last.bpm) / 60;
  const end = began + Math.max(1, Math.ceil((stops - began) / perBar - 0.02)) * perBar;

  // The song under the recording, and after it as it was
  const goesOn = s.tracks.some(t => t.clips.some(x => x.id !== clipId && x.start + x.length > end + HAIR));
  const kept = <T extends { beat: number }>(all: readonly T[] | undefined) => all?.filter(x => x.beat < from0 || (goesOn && x.beat > end));
  const { tempos: _t, meters: _m, keys: _k, ...plain } = s, tempos = kept(s.tempos), meters = kept(s.meters), keys = key ? kept(s.keys) : s.keys;
  let next: Song = { ...plain, ...(tempos?.length ? { tempos } : {}), ...(meters?.length ? { meters } : {}), ...(keys?.length ? { keys } : {}) };
  next = putMeter(next, from0, perBar);
  for (const p of parts) {
    const at = p === parts[0] ? from0 : bar + p.i - d;
    if (at < end && Math.abs(tempoAt(next, at) - p.bpm) > 1e-3) next = putTempo(next, at, p.bpm);
  }
  if (goesOn) {
    next = putMeter(next, end, barAt(s, end).length);
    if (Math.abs(tempoAt(next, end) - tempoAt(s, end)) > 1e-3) next = putTempo(next, end, tempoAt(s, end));
  }
  const semis = Math.round(c.audio.semis ?? 0), after = goesOn ? keyAt(s, end) : undefined;
  if (key) next = putKey(next, from0, key);
  if (key && after) next = putKey(next, end, after);

  const { bpm: _bpm, ...audio } = c.audio, own = parts.length === 1 ? { bpm } : {}, pace: Tempo = parts.length === 1 ? { bpm } : next;
  next = putClip(next, place.trackId, {
    ...c, start, length: Math.max(MIN_LENGTH, tidy(beatsIn(pace, start, win.to - from))), audio: { ...audio, ...own, at: tidy(from > 0 ? -beatsBack(pace, start, from) || 0 : 0) },
  });

  if (chords) {
    const there = harmony.chords.map(x => ({ chord: transposeChord(makeChord(x.root, x.kind, x.bass), semis), beat: Math.max(began, bar + x.beat - d) })).filter(x => x.beat < end);
    const row = there.flatMap((x, i): TimedChord[] => { const length = (there[i + 1]?.beat ?? end) - x.beat; return length > 0 ? [{ chord: x.chord, length }] : []; });
    if (row.length) {
      const was = goesOn ? chordAt(s.chords, end) : undefined;
      next = putTimedChords(next, there.find((x, i) => (there[i + 1]?.beat ?? end) > x.beat)!.beat, row);
      if (goesOn && was?.beat !== end) next = putTimedChords(next, end, [{ chord: was ?? makeChord(0, 'none'), length: MIN_LENGTH }]);
    }
  }
  return { song: next, bar, beat: d, bpm, changes: parts.length - 1 };
}

/** The chords bar by bar, from the first whole bar, as “D | A Bm | %”, where % is a bar in which the chord goes on. most: how many bars are told. */
export function heardChords({ beat: { perBar, first, at }, harmony }: WayHeard, { key, semis = 0, most = Infinity }: { key?: SongKey; semis?: number; most?: number } = {}): string {
  const bars = Math.ceil((at.length - first) / perBar), out: string[] = [];
  for (let b = 0; b < Math.min(bars, most); b++) {
    const from = first + b * perBar, here = harmony.chords.filter(c => (c.beat >= from && c.beat < from + perBar) || (!b && c.beat < from && !harmony.chords.some(o => o.beat > c.beat && o.beat <= from)));
    out.push(here.map(c => chordName(transposeChord(c, Math.round(semis)), key)).join(' ') || '%');
  }
  return out.join(' | ') + (bars > most ? ' | …' : '');
}
