// Clips that follow the chords of the song: how their notes move from the chords they were written over to the chords there now.
// The written notes stay as they are; what is heard is worked out when it is played or drawn (docs/harmony-plan.md, decision 59).
// core/songPlayback.ts plays it, and core/followClips.ts switches it on and off.
import { chordAt, CHORDS, MAX_CHORDS, sanitizeChords, type Chord, type ChordChange } from './chords';
import { wrap } from './params';
import { keyAt, MAX_PITCH, moveInKey, nearestInKey, plainKey, sameNotes, sanitizeKey, stepsBetween, type SongKey } from './scales';
import type { Clip, Note, Song } from './song';

/** How a clip's notes follow. shape: all move with the root, as a bass or a riff; near: each goes to the nearest note, as held chords do. */
export type FollowWay = 'shape' | 'near';
/** What a clip that follows remembers. over: the chords its notes were written over, in beats from the clip's start; in a repeating clip those of one round. key: the key they were written in, where that is known. */
export interface Follow { way: FollowWay; over: ChordChange[]; key?: SongKey }
/** The chords and the keys of a song, which notes follow. */
export type Harmony = Pick<Song, 'chords' | 'key' | 'keys'>;

/** The ways, as the user reads them. */
export const FOLLOW_WAYS: Record<FollowWay, string> = { shape: 'keep the shape', near: 'move as little as possible' };

/** A note played this much ahead of a chord was meant for it, in beats; and notes less apart than TOGETHER make one chord. */
export const AHEAD = 0.1;
const TOGETHER = 1 / 16;
const tidy = (beat: number) => Math.round(beat * 1e6) / 1e6;

/** What a clip remembers, read back from storage; undefined if it does not follow. */
export function sanitizeFollow(x: unknown): Follow | undefined {
  const { way, over, key } = (x ?? {}) as Partial<Follow>, own = sanitizeKey(key);
  return way === 'shape' || way === 'near' ? { way, over: sanitizeChords(over, true), ...(own ? { key: own } : {}) } : undefined;
}

// ---------------------------------------------------------------------------------------------------
// Moving notes from one chord to another

const sounds = (c?: Chord): c is Chord => !!c && c.kind !== 'none';
/** Whether two chords have the same notes, so that nothing moves between them. No chord is like no other. */
const alike = (a?: Chord, b?: Chord) => (sounds(a) && sounds(b) ? a.root === b.root && a.kind === b.kind : !sounds(a) && !sounds(b));

/** Which note of a chord a pitch is: 0 for its root, then its third, fifth and so on; −1 for none. */
const memberOf = (c: Chord, pitch: number) => CHORDS[c.kind].notes.findIndex(n => (c.root + n) % 12 === pitch % 12);
/** Every pitch of a chord there is, from the lowest up. */
const pitchesOf = (c: Chord) => Array.from({ length: MAX_PITCH + 1 }, (_, p) => p).filter(p => memberOf(c, p) >= 0);
/** A pitch brought back into the range of MIDI by octaves. */
const fold = (pitch: number) => (pitch < 0 ? wrap(pitch, 12) : pitch > MAX_PITCH ? pitch - 12 * Math.ceil((pitch - MAX_PITCH) / 12) : pitch);

/** Pitches, from the lowest up, each moved to one of others so that they keep their order, no two meet, and they move as little as they can together. */
function spread(pitches: readonly number[], to: readonly number[]): number[] {
  // cost[i][j]: the least that the first i pitches move with the i-th at to[j] or lower; at: which one that is
  const cost: number[][] = [], at: number[][] = [];
  for (const [i, p] of pitches.entries()) {
    cost.push([]); at.push([]);
    for (const [j, t] of to.entries()) {
      const here = (i ? (j ? cost[i - 1][j - 1] : Infinity) : 0) + Math.abs(t - p), before = j ? cost[i][j - 1] : Infinity;
      cost[i].push(Math.min(here, before));
      at[i].push(here < before ? j : j ? at[i][j - 1] : j);
    }
  }
  const out: number[] = [];
  for (let i = pitches.length - 1, j = to.length - 1; i >= 0; i--) { j = at[i][j]; out.unshift(to[j]); j--; }
  return out;
}

/** The pitch of a note moved with the root of its chord, which goes the shorter way. was: the key it was written in, if that is not the one there now. */
function keepShape(pitch: number, from: Chord, to: Chord, key?: SongKey, was?: SongKey): number {
  const by = wrap(to.root - from.root + 6, 12) - 6, member = memberOf(from, pitch);
  if (member >= 0) {
    const then = CHORDS[from.kind].notes[member], now = CHORDS[to.kind].notes[member];
    return now === undefined ? spread([fold(pitch + by)], pitchesOf(to))[0] : fold(pitch + by + now - then);
  }
  if (!key) return fold(pitch + by);
  // Steps can only be counted within one key. From another, the note goes as far as the root does, and to the nearest note of the key
  if (was && !sameNotes(was, key)) return nearestInKey(key, fold(pitch + by));
  const root = 60 + from.root;
  return fold(moveInKey(key, pitch, stepsBetween(key, nearestInKey(key, root), nearestInKey(key, root + by))));
}

/** Notes that sound together, moved from the chord they were written over to another. The same chord, or none on either side, leaves them. key: the one they come to; was: the one they were written in, if known. */
export function followNotes(pitches: readonly number[], from: Chord | undefined, to: Chord | undefined, way: FollowWay, key?: SongKey, was?: SongKey): number[] {
  if (!sounds(from) || !sounds(to) || alike(from, to)) return [...pitches];
  if (way === 'shape') return pitches.map(p => keepShape(p, from, to, key, was));
  const own = [...new Set(pitches)].filter(p => memberOf(from, p) >= 0).sort((a, b) => a - b), moved = spread(own, pitchesOf(to));
  return pitches.map(p => { const i = own.indexOf(p); return i >= 0 ? moved[i] : key ? nearestInKey(key, p) : p; });
}

// ---------------------------------------------------------------------------------------------------
// The notes of a clip

/** The chord a note at a beat belongs to. */
const chordOf = (chords: readonly ChordChange[] | undefined, beat: number) => chordAt(chords, beat + AHEAD);

/** A clip's notes in one of its rounds, by their places in the clip: the pitch each is heard at, or −1 where another takes its place. */
function movePitches(c: Clip, follow: Follow, round: number, h: Harmony): number[] {
  const out = c.notes.map(n => n.pitch);
  const order = c.notes.map((n, i) => ({ n, i, from: chordOf(follow.over, n.start), to: chordOf(h.chords, round + n.start) })).sort((a, b) => a.n.start - b.n.start);
  for (let a = 0, b = 0; a < order.length; a = b) {
    const first = order[a];
    for (b = a + 1; b < order.length && order[b].n.start - first.n.start < TOGETHER && order[b].from === first.from && order[b].to === first.to;) b++;
    if (alike(first.from, first.to)) continue;
    const group = order.slice(a, b), heard = new Map<number, { n: Note; i: number }>();
    followNotes(group.map(x => x.n.pitch), first.from, first.to, follow.way, keyAt(h, round + first.n.start + AHEAD), follow.key).forEach((pitch, k) => {
      const { n, i } = group[k], met = heard.get(pitch);
      // Notes that were apart and now meet play once, for as long as the longer one
      if (met && met.n.pitch !== n.pitch) { out[met.n.length >= n.length ? i : met.i] = -1; if (met.n.length >= n.length) return; }
      out[i] = pitch;
      heard.set(pitch, { n, i });
    });
  }
  return out;
}

/** What was worked out for a clip, while the chords and the key stay the same. The transport asks for it many times a second. */
interface Known extends Harmony { rounds: Map<number, number[]>; settled?: Clip }
const known = new WeakMap<Clip, Known>();
/** The most rounds of a clip that are remembered. */
const MOST_ROUNDS = 256;

function knownOf(c: Clip, { chords, key, keys }: Harmony): Known {
  let k = known.get(c);
  if (!k || k.chords !== chords || k.key !== key || k.keys !== keys) known.set(c, (k = { chords, key, keys, rounds: new Map() }));
  return k;
}

/** The pitches a clip's notes are heard at in the round that starts at a beat of the song, or −1 for a note that is not; undefined if they are heard as written. */
export function heardPitches(c: Clip, round: number, h: Harmony | undefined): readonly number[] | undefined {
  if (!c.follow || !h?.chords) return undefined;
  const { rounds } = knownOf(c, h);
  let p = rounds.get(round);
  if (!p) {
    if (rounds.size >= MOST_ROUNDS) rounds.clear();
    rounds.set(round, (p = movePitches(c, c.follow, round, h)));
  }
  return p;
}

/** Chords one after another without those that only repeat the last. */
const without = (chords: readonly ChordChange[]) => chords.filter((c, i) => (i ? !(alike(c, chords[i - 1]) && c.bass === chords[i - 1].bass) : c.kind !== 'none')).slice(0, MAX_CHORDS);

/**
 * The chords of the song under a clip's notes, in beats from its start, for it to remember. Where there is none, it goes on remembering
 * the one from before, so that taking a chord away and putting it back moves nothing.
 */
export function chordsUnder(c: Clip, chords: readonly ChordChange[] | undefined): ChordChange[] {
  const from = c.notes.reduce((m, n) => Math.min(m, n.start), 0), to = c.notes.reduce((m, n) => Math.max(m, n.start + AHEAD), c.loop ?? c.length);
  const now = (chords ?? []).map(x => ({ ...x, beat: tidy(x.beat - c.start) })), was = c.follow?.over ?? [];
  const beats = [...new Set([from, ...[...now, ...was].map(x => x.beat).filter(b => b > from && b < to)])].sort((a, b) => a - b);
  return without(beats.map((beat): ChordChange => {
    const there = chordAt(now, beat), chord = sounds(there) ? there : chordAt(was, beat);
    return chord ? { ...chord, beat } : { beat, root: 0, kind: 'none' };
  }));
}

/** What a clip remembers whose notes are written over the chords there now: those chords, and the key there. */
export function writtenOver(c: Clip, way: FollowWay, h: Harmony): Follow {
  const key = keyAt(h, c.start) ?? c.follow?.key;
  return { way, over: chordsUnder(c, h.chords), ...(key ? { key: plainKey(key) } : {}) };
}

/** Whether two memories of a clip come to the same. One that knows of no key is not made anew for that alone. */
const alikeFollow = (was: Follow, now: Follow) => JSON.stringify(was.over) === JSON.stringify(now.over) && (!was.key || (!!now.key && sameNotes(was.key, now.key)));

/**
 * A clip that follows with its notes as they are heard, in a repeating clip in its first round, and written over the chords there now: what
 * is shown and edited. It sounds the same. A clip that is so already, or does not follow, is returned itself, and the same clip gives the
 * same notes each time, as the piano roll knows a note by being the same object.
 */
export function settled(c: Clip, h: Harmony | undefined): Clip {
  const pitches = heardPitches(c, c.start, h);
  if (!c.follow || !pitches) return c;
  const k = knownOf(c, h!);
  if (!k.settled) {
    const follow = writtenOver(c, c.follow.way, h!), same = pitches.every((p, i) => p === c.notes[i].pitch);
    const notes = same ? c.notes : c.notes.flatMap((n, i) => (pitches[i] < 0 ? [] : pitches[i] === n.pitch ? [n] : [{ ...n, pitch: pitches[i] }]));
    k.settled = same && alikeFollow(c.follow, follow) ? c : { ...c, notes, follow };
    // What was settled stays so: it need not be compared again
    if (k.settled !== c) knownOf(k.settled, h!).settled = k.settled;
  }
  return k.settled;
}

/** What a clip remembers after its start moved by some beats and its notes stayed. loop: what it repeats, where the notes come round. */
export function shiftFollow({ over, ...rest }: Follow, by: number, loop?: number): Follow {
  if (!loop) return { ...rest, over: over.map(c => ({ ...c, beat: tidy(c.beat - by) })) };
  const turn = (beat: number) => tidy(wrap(beat - by, loop)) % loop;
  const at = (beat: number, to: number): [number, ChordChange] => [to, { ...(chordAt(over, beat) ?? { root: 0, kind: 'none' }), beat: to }];
  const byBeat = new Map([at(0, turn(0)), ...over.filter(c => c.beat > 0 && c.beat < loop).map(c => at(c.beat, turn(c.beat))), at(wrap(by, loop), 0)]);
  return { ...rest, over: without([...byBeat.values()].sort((a, b) => a.beat - b.beat)) };
}
