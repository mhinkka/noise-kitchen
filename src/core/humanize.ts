// Humanizing notes: small random changes of when and how hard they are played, as nobody plays twice the same. Pure rules. The same seed gives
// the same changes, so that the amounts can be turned up and down without the notes jumping about. See decision 101.
import { MIN_VELOCITY, playedBeats } from './notes';
import { clamp } from './params';
import { MIN_LENGTH, putClip, type Clip, type Note, type Song } from './song';
import { tempoAt } from './songTime';
import { placedClips } from './timeline';
import { writtenOut } from './writtenOut';

/** A number to start the random changes of one humanizing from. */
export const newSeed = () => Math.floor(Math.random() * 2 ** 32);

/** How much is changed at most: the time in milliseconds, early or late, and the velocity as a part of the whole range, softer or louder. */
export interface Humanizing { ms: number; vel: number }

/** The most that can be asked for. More than this sounds like mistakes. */
export const MOST_HUMAN: Humanizing = { ms: 50, vel: 0.4 };
/** What is asked for until the user has chosen. */
export const DEFAULT_HUMAN: Humanizing = { ms: 12, vel: 0.12 };

/** Amounts read back, within what can be asked for. */
export function tidyHumanizing(x: unknown): Humanizing {
  const { ms, vel } = (x && typeof x === 'object' ? x : {}) as Partial<Record<keyof Humanizing, unknown>>;
  const within = (v: unknown, most: number, def: number) => (typeof v === 'number' && Number.isFinite(v) ? clamp(v, 0, most) : def);
  return { ms: within(ms, MOST_HUMAN.ms, DEFAULT_HUMAN.ms), vel: within(vel, MOST_HUMAN.vel, DEFAULT_HUMAN.vel) };
}

/** Starts this close, in beats, belong to one chord or hit. */
const TOGETHER = 1e-3;
/** How much of a move the notes of a chord share: they stay together, as one hand plays them. */
const SHARED = 0.75;

/** Random numbers from −1 to 1, those near 0 the likeliest, in the same order for the same seed (mulberry32). */
function wobble(seed: number): () => number {
  let a = seed >>> 0;
  const next = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), a | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return () => next() + next() - 1;
}

/**
 * Notes, each moved a little and played a little softer or louder; one in the same place for each given. bpm: the tempo there. end: the beat of
 * the clip that notes must start before. all: every note of the clip, whose starts the moved notes must not run into.
 * A note that lasted until the next one still does, so that a melody has no new gaps, and none that ended before another note now overlaps it.
 */
export function humanizeNotes(notes: readonly Note[], by: Humanizing, seed: number, { bpm, end, all = notes }: { bpm: number; end: number; all?: readonly Note[] }): Note[] {
  const random = wobble(seed), most = (by.ms / 1000) * (bpm / 60), moved = new Map<Note, Note>();
  const order = [...notes].sort((a, b) => a.start - b.start || a.pitch - b.pitch);
  let shared = 0, last = -Infinity;
  for (const n of order) {
    if (n.start - last > TOGETHER) { shared = random(); last = n.start; }
    // Always as many numbers for each note, so that a change of one amount leaves the other as it was
    const shift = (shared * SHARED + random() * (1 - SHARED)) * most, louder = random() * by.vel;
    const played = n.start >= 0 && n.start < end; // those the clip only keeps stay out of it
    const start = played ? clamp(n.start + shift, 0, Math.max(n.start, end - MIN_LENGTH)) : n.start;
    moved.set(n, { ...n, start, vel: clamp(n.vel + louder, Math.min(n.vel, MIN_VELOCITY), 1) });
  }
  // Where the notes that follow start now, by where they did
  const starts = [...all].map(n => ({ was: n.start, now: (moved.get(n) ?? n).start })).sort((a, b) => a.was - b.was);
  for (const n of order) {
    const m = moved.get(n)!, over = n.start + n.length;
    const at = firstFrom(starts, Math.max(over, n.start + 2 * TOGETHER) - TOGETHER);
    if (at === starts.length) continue;
    let next = starts[at].now;
    for (let i = at; i < starts.length && starts[i].was - starts[at].was <= TOGETHER; i++) next = Math.min(next, starts[i].now);
    const joined = starts[at].was - over <= TOGETHER;
    m.length = Math.max(MIN_LENGTH, joined ? next - m.start : Math.min(m.length, next - m.start));
  }
  return notes.map(n => moved.get(n)!);
}

/** The first place in a sorted list that starts at a beat or later. */
function firstFrom(starts: readonly { was: number }[], beat: number): number {
  let a = 0, b = starts.length;
  while (a < b) { const mid = (a + b) >> 1; if (starts[mid].was < beat) a = mid + 1; else b = mid; }
  return a;
}

/**
 * Notes of a clip to humanize, as they were before: the clip, as heard, its track, and which of its notes. rounds: how many a repeating clip
 * has, which are written out in it, so that each comes out different.
 */
export interface HumanTarget { trackId: string; clip: Clip; notes: readonly Note[]; bpm: number; rounds?: number }

/** The notes of a clip that are meant, as a target; undefined if there are none. meant: told each note and the one it repeats, itself in the first round. */
export function humanTarget(s: Song, trackId: string, written: Clip, meant: (n: Note, origin: Note) => boolean = () => true): HumanTarget | undefined {
  if (written.kind !== 'notes') return undefined;
  const { clip, origin, rounds } = writtenOut(s, written), notes = clip.notes.filter(n => meant(n, origin.get(n) ?? n));
  return notes.length ? { trackId, clip, notes, bpm: tempoAt(s, clip.start), ...(rounds ? { rounds } : {}) } : undefined;
}

/** All the notes of some clips, or for one clip those in `only` in all its rounds, as targets. Recordings and clips without notes have none. */
export function humanTargets(s: Song, clipIds: readonly string[], only?: readonly Note[]): HumanTarget[] {
  const chosen = only?.length ? new Set(only) : undefined;
  return placedClips(s, clipIds).flatMap(({ trackId, clip }) => humanTarget(s, trackId, clip, (_, origin) => !chosen || chosen.has(origin)) ?? []);
}

/** The notes of each target humanized, in the order of its notes, always from how they were, so that other amounts take the place of the last ones. */
export const humanized = (targets: readonly HumanTarget[], by: Humanizing, seed: number): Note[][] =>
  targets.map((t, i) => humanizeNotes(t.notes, by, seed + i, { bpm: t.bpm, end: playedBeats(t.clip), all: t.clip.notes }));

/** The song with the notes of its targets as given: one in the same place for each. */
export const putTargets = (s: Song, targets: readonly HumanTarget[], notes: readonly (readonly Note[])[]): Song =>
  targets.reduce((x, t, i) => {
    const into = new Map(t.notes.map((n, k) => [n, notes[i][k]]));
    return putClip(x, t.trackId, { ...t.clip, notes: t.clip.notes.map(n => into.get(n) ?? n) });
  }, s);
