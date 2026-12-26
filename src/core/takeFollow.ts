// Recordings that follow the chords of the song: each note that is sung or played in one is bent from the chord it was sung over to the chord there
// now, by the rules that clips of notes follow by (chordFollow.ts). The recording remembers its notes and their chords in seconds of the sample, so
// moving, splitting and stretching it change nothing here. What is heard at a place of the song is the recording with those bends beside the painted
// ones, and is made as any painted pitch is (madeTake.ts). Pure rules; core/followClips.ts switches it on and off. See decision 141.
import type { Melody } from './analysis/melody';
import type { AudioTake } from './audioClips';
import { paceOf } from './audioTime';
import { AHEAD, followNotes, type FollowWay, type Harmony } from './chordFollow';
import { chordAt, CHORDS, makeChord, type Chord } from './chords';
import { keyAt, MAX_PITCH, plainKey, sameNotes, sanitizeKey, type SongKey } from './scales';
import { beatsIn, type Tempo } from './songTime';
import { lineValue, noteLine, summedLines, type TakeLine } from './takeLines';
import { firstSound, roundStart } from './takeRounds';

/** A note in a recording: where it begins and how long it is, in seconds of the sample; the pitch it is heard at when nothing moves it; and which of the chords it was sung over, −1 for none. */
export type TakeNote = readonly [at: number, secs: number, pitch: number, over: number];
/** What a recording that follows remembers: how, the chords its notes were sung over, the notes in their order, and the key they were in where that is known. */
export interface TakeFollow { way: FollowWay; over: readonly Chord[]; notes: readonly TakeNote[]; key?: SongKey }

/** The most notes that are remembered: more than anyone sings in the time that is listened to. */
const MAX_TAKE_NOTES = 4000;
const tidy = (secs: number) => Math.round(secs * 1e3) / 1e3;

/** What a recording remembers, read back from storage; undefined if it does not follow, or makes no sense. */
export function sanitizeTakeFollow(x: unknown): TakeFollow | undefined {
  const { way, over, notes, key } = (x ?? {}) as Partial<Record<keyof TakeFollow, unknown>>;
  if ((way !== 'shape' && way !== 'near') || !Array.isArray(over) || !Array.isArray(notes)) return undefined;
  const whole = (n: unknown, max: number): n is number => Number.isInteger(n) && (n as number) >= 0 && (n as number) <= max;
  const chords = over.map((c: Partial<Chord> | null): Chord => (c && whole(c.root, 11) && typeof c.kind === 'string' && Object.keys(CHORDS).includes(c.kind) ? makeChord(c.root, c.kind, whole(c.bass, 11) ? c.bass : undefined) : { root: 0, kind: 'none' }));
  const good = notes.slice(0, MAX_TAKE_NOTES).filter((n: unknown): n is TakeNote => Array.isArray(n) && n.length === 4 && n.every(v => typeof v === 'number' && Number.isFinite(v)) && n[0] >= 0 && n[1] > 0 && whole(n[2], MAX_PITCH) && Number.isInteger(n[3]) && n[3] >= -1 && n[3] < chords.length);
  const own = sanitizeKey(key);
  return good.length ? { way, over: chords, notes: good.sort((a, b) => a[0] - b[0]), ...(own ? { key: own } : {}) } : undefined;
}

/** Whether two recordings follow alike: the parts of a split one share what they remember, or, once read back, hold the same. */
export const sameFollow = (a: TakeFollow | undefined, b: TakeFollow | undefined) =>
  a === b || (!!a && !!b && a.way === b.way && a.notes.length === b.notes.length && a.notes.every((n, i) => n.every((v, k) => v === b.notes[i][k])) && JSON.stringify([a.over, a.key]) === JSON.stringify([b.over, b.key]));

/** The beat of the song at which a stretch of the sample begins to sound. first: the beat of the first sound. */
function beatOf(take: AudioTake, t: Tempo, first: number, at: number, secs: number): number {
  return first + beatsIn(paceOf(t, take, first), first, Math.max(0, take.back ? take.secs - at - secs : at));
}

/** How far notes are off together, in semitones, −0.5 to 0.5; 0 where they are off each in its own way. */
function offTogether(notes: readonly { pitch: number; secs: number }[]): number {
  let x = 0, y = 0, all = 0;
  for (const { pitch, secs } of notes) { x += secs * Math.cos(2 * Math.PI * pitch); y += secs * Math.sin(2 * Math.PI * pitch); all += secs; }
  return Math.hypot(x, y) > all / 2 ? Math.atan2(y, x) / (2 * Math.PI) : 0;
}

/**
 * What a recording has to remember to follow from now on, its notes being taken as sung over the chords there now; undefined if none of them has a
 * chord. start: the beat of the clip, or of its first round, that plays it. Notes that are not sure are left out, and stay as they are.
 */
export function sungOver(take: AudioTake, start: number, melody: Melody, way: FollowWay, s: Tempo & Harmony): TakeFollow | undefined {
  const first = firstSound(s, start, take), r = take.rounds, over: Chord[] = [];
  const heard = melody.notes.filter(n => n.sure).map(n => ({ at: n.at, secs: n.secs, pitch: n.sung + (take.semis ?? 0) + (take.bends ? lineValue(take.bends, n.at + n.secs / 2) : 0) }));
  const off = offTogether(heard);
  const notes = heard.flatMap(({ at, secs, pitch }): TakeNote[] => {
    const now = Math.round(pitch - off);
    if (now < 0 || now > MAX_PITCH) return [];
    // Every round of a recording made over a loop was sung over the same chords as the one that plays
    const there = r ? roundStart(r) + (((at - roundStart(r)) % r.each) + r.each) % r.each : at;
    const chord = chordAt(s.chords, beatOf(take, s, first, there, secs) + AHEAD);
    if (!chord || chord.kind === 'none') return [[tidy(at), tidy(secs), now, -1]];
    const { beat: _beat, ...plain } = chord, known = over.findIndex(c => c.root === plain.root && c.kind === plain.kind);
    return [[tidy(at), tidy(secs), now, known < 0 ? over.push(plain) - 1 : known]];
  }).slice(0, MAX_TAKE_NOTES);
  const key = keyAt(s, start);
  return over.length ? { way, over, notes, ...(key ? { key: plainKey(key) } : {}) } : undefined;
}

/** What was worked out for a recording, while the song's chords, keys and tempo stay the same objects. The player asks again and again. */
interface Known { harmony: readonly unknown[]; rounds: Map<number, AudioTake> }
const known = new WeakMap<AudioTake, Known>();
/** The most rounds of a clip that are remembered. */
const MOST_ROUNDS = 256;

/** How far the chords bend a recording along the way, in semitones by seconds of the sample; undefined where they leave it as it is. first: the beat of its first sound. */
function chordLine(take: AudioTake, { way, over, notes, key }: TakeFollow, t: Tempo, first: number, h: Harmony): TakeLine | undefined {
  let moved = false;
  const line = notes.map(([at, secs, pitch, k]) => {
    const beat = beatOf(take, t, first, at, secs) + AHEAD, now = keyAt(h, beat);
    const by = k < 0 ? 0 : followNotes([pitch], over[k], chordAt(h.chords, beat), way, now, key)[0] - pitch;
    moved ||= by !== 0;
    return { at, secs, by };
  });
  return moved ? noteLine(line) : undefined;
}

/** A recording as it is heard where its first sound is at a beat of the song: with the bends of the chords there beside the painted ones. One that does not follow, or that the chords leave alone, is returned itself. */
export function heardTake(take: AudioTake, t: Tempo, first: number, h: Harmony | undefined): AudioTake {
  if (!take.follow || !h?.chords) return take;
  const harmony = [h.chords, h.key, h.keys, t.bpm, t.tempos];
  let k = known.get(take);
  if (!k || k.harmony.some((x, i) => x !== harmony[i])) known.set(take, (k = { harmony, rounds: new Map() }));
  let heard = k.rounds.get(first);
  if (!heard) {
    const line = chordLine(take, take.follow, t, first, h);
    heard = line ? { ...take, bends: summedLines(take.bends, line, 'bends') } : take;
    if (k.rounds.size >= MOST_ROUNDS) k.rounds.clear();
    k.rounds.set(first, heard);
  }
  return heard;
}

/** What a recording remembers once some of its notes were bent to others: the pitch each is at now, by where it begins. */
export function followRetuned(f: TakeFollow, pitches: readonly { at: number; pitch: number }[]): TakeFollow {
  const by = new Map(pitches.map(p => [tidy(p.at), Math.min(MAX_PITCH, Math.max(0, Math.round(p.pitch)))]));
  return { ...f, notes: f.notes.map((n): TakeNote => { const pitch = by.get(n[0]); return pitch === undefined || pitch === n[2] ? n : [n[0], n[1], pitch, n[3]]; }) };
}

/** The chord and the key that a note of a recording was sung over, by where it begins, as a song that has nothing else; undefined for a note it does not know. */
export function sungIn(f: TakeFollow, at: number, now: SongKey | undefined): Harmony | undefined {
  const n = f.notes.find(x => x[0] === tidy(at)), key = f.key && now && sameNotes(f.key, now) ? now : f.key ?? now;
  return n && { ...(n[3] >= 0 ? { chords: [{ ...f.over[n[3]], beat: 0 }] } : {}), ...(key ? { key } : {}) };
}

/** What a recording remembers of a part of its sample, which becomes a sample of its own. */
export function followPart(f: TakeFollow, from: number, to: number): TakeFollow | undefined {
  const notes = f.notes.flatMap(([at, secs, pitch, k]): TakeNote[] => { const a = Math.max(from, at), b = Math.min(to, at + secs); return b > a ? [[tidy(a - from), tidy(b - a), pitch, k]] : []; });
  return notes.length ? { ...f, notes } : undefined;
}
