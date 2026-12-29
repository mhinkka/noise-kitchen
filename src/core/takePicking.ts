// Making one good take of several, of recordings or of notes: laying a new one over those at the same place, so that they become takes to choose from, and picking
// which take plays in a stretch of the song, for which clips are cut and put together again as needed. Pure rules; ui/tracks/takeRows.tsx
// shows the takes under each other. See decision 104.
import { isAudioClip, type AudioClip } from './audioClips';
import { clipWithin } from './clipCut';
import { unlinked } from './clipLinks';
import { uid } from './patch';
import { putClip, type Clip, type Song, type Track } from './song';
import { goesOnFrom, identified, joinedClips, noteTakesIn, withNoteTakes, type NoteTake } from './noteTakes';
import { choiceCount, choiceNow, hasUnder, takeCount, takesIn, withChoice, withoutChoice, withoutPlaying, withTakes, type SpareTake } from './takeChoices';
import { sameFollow } from './takeFollow';
import { sameLine } from './takeLines';
import { isAmong, noteKey } from './takeRows';
import { resizeClip } from './timeline';

/** The shortest piece worth making, in beats: takes that only touch are left alone, and a pick this near the end of a clip goes up to it. */
const LEAST = 1 / 8;
/** Slack for comparing beats. */
const HAIR = 1e-4;

const endOf = (c: Clip) => c.start + c.length;
const near = (a: number, b: number) => Math.abs(a - b) < HAIR;
/** The most rounds of a repeating recording written out as clips, so that each can hold takes. */
const MOST_ROUNDS = 64;
/** Whether a clip can be laid over others as it is: one that does not repeat, as its rounds each need their own takes. */
const holds = (c: Clip) => !c.loop;
/** Whether two clips can become takes of each other: recordings, or notes. */
const alike = (a: Clip, b: Clip) => a.kind === b.kind;
const meet = (a: Clip, b: Clip) => Math.min(endOf(a), endOf(b)) - Math.max(a.start, b.start) >= LEAST;
/** Whether two are stretched alike: the parts of a split recording have the same paces, or, once read back, equal ones. */
const samePaces = (a: SpareTake['paces'], b: SpareTake['paces']) => a === b || (a?.length === b?.length && !!a?.every((p, i) => p.beat === b![i].beat && p.bpm === b![i].bpm));
const sameTake = (a: SpareTake, b: SpareTake) => a.sample === b.sample && a.bpm === b.bpm && samePaces(a.paces, b.paces) && a.semis === b.semis && a.back === b.back && sameLine(a.bends, b.bends) && sameFollow(a.follow, b.follow) && near(a.off, b.off);

/** Some clips of a track in place of one, the first of them under its id, so that what is selected or open stays so. */
const named = (id: string, parts: readonly Clip[]) => parts.map((p, i) => ({ ...p, id: i ? uid('clip') : id }));

/** Whether some clips on top lie over others that can become takes with them. */
export const canStack = (s: Song, top: readonly string[]) =>
  s.tracks.some(t => t.clips.some(c => top.includes(c.id) && stacks(c) && t.clips.some(x => stacks(x) && alike(x, c) && !top.includes(x.id) && meet(x, c))));

/** Whether a clip can hold takes once its rounds are written out. */
const stacks = (c: Clip) => (!c.loop || c.length / c.loop <= MOST_ROUNDS);

/** A track with the repeating clips that are laid over others, or lie under them, written out as a clip for each round there. top: those laid over; returns them with the ids of their rounds. */
function writtenOut(s: Song, t: Track, top: readonly string[]): { track: Track; top: readonly string[] } {
  const added: string[] = [];
  let changed = false;
  const isTop = (c: Clip) => top.includes(c.id);
  const clips = t.clips.flatMap(c => {
    const met = c.loop && stacks(c) ? t.clips.filter(x => stacks(x) && alike(x, c) && isTop(x) !== isTop(c) && meet(x, c)) : [];
    if (!met.length) return [c];
    changed = true;
    const from = Math.max(c.start, Math.min(...met.map(x => x.start))), to = Math.min(endOf(c), Math.max(...met.map(endOf))), loop = c.loop!;
    // Whole rounds, but for the first and the last that are met
    const cuts = [from, ...Array.from({ length: Math.ceil(c.length / loop) }, (_, k) => c.start + k * loop).filter(b => b > from + HAIR && b < to - HAIR), to];
    const part = (a: number, b: number) => clipWithin(c, { from: a, to: b }, s, t).map(p => { const { loop: round, ...once } = p; return round && p.length <= round + HAIR ? once : p; });
    const parts = named(c.id, [...part(0, from), ...cuts.slice(1).flatMap((b, i) => part(cuts[i], b)), ...part(to, Infinity)]);
    if (isTop(c)) added.push(...parts.slice(1).map(p => p.id));
    return parts;
  });
  return !changed ? { track: t, top } : { track: { ...t, clips }, top: [...top, ...added] };
}

/** A piece of a recording with those under it as takes. above: the takes it comes after, where it is not to be the last. */
function overRecordings(piece: AudioClip, under: readonly AudioClip[], above?: ReadonlySet<string>): Clip {
  const at = piece.start + piece.audio.at, all: SpareTake[] = [];
  for (const x of under) {
    for (const take of takesIn(x.audio)) {
      const placed = { ...take, off: x.start + x.audio.at + take.off - at };
      if (above || !all.some(o => sameTake(o, placed))) all.push(placed);
    }
  }
  const own = takesIn(piece.audio), now = piece.audio.spares?.now ?? 0;
  // Put into a take by hand, it may be the same as another there, which is not to go
  const older = above ? all.filter(o => isAmong(above, o, at + o.off)) : all.filter(o => !own.some(x => sameTake(x, o))), rest = above ? all.filter(o => !older.includes(o)) : [];
  return { ...piece, audio: withTakes(piece.audio, [...older, ...own, ...rest], older.length + now) };
}

/** The same for a piece of a clip of notes. It is linked no more, as what lies under it here does not lie under the others. */
function overNotes(s: Song, t: Track, piece: Clip, under: readonly Clip[], above?: ReadonlySet<string>): Clip {
  const own = noteTakesIn(piece), ids = new Set(own.map(o => o.id)), all: NoteTake[] = [];
  for (const x of under) {
    const [part] = clipWithin(x, { from: piece.start, to: endOf(piece) }, s, t);
    for (const take of part ? noteTakesIn(resizeClip(part, 'start', piece.start, 0)) : []) {
      const id = ids.has(take.id) ? uid('take') : take.id;
      ids.add(id);
      all.push({ ...take, id });
    }
  }
  const older = above ? all.filter(o => above.has(noteKey(o.id))) : all, rest = all.filter(o => !older.includes(o));
  return unlinked(withNoteTakes(piece, [...older, ...own, ...rest], older.length + (piece.takes?.now ?? 0)));
}

/** A track with one of its clips laid over the others there. over: those on top with it, which stay as they are; above: the takes it comes after in their order, where it is not to be the last. */
function laidOver(s: Song, was: Track, id: string, over: readonly string[], above?: ReadonlySet<string>): Track {
  const isUnder = (x: Clip, c: Clip) => holds(x) && alike(x, c) && !over.includes(x.id) && meet(x, c), top = was.clips.find(x => x.id === id);
  if (!top || !holds(top) || !was.clips.some(x => isUnder(x, top))) return was;
  // Notes are told apart by the ids of their takes, also in the parts left beside
  const t = isAudioClip(top) ? was : { ...was, clips: was.clips.map(x => (x === top || isUnder(x, top) ? identified(x) : x)) }, c = t.clips.find(x => x.id === id);
  if (!c) return was;
  const under = t.clips.filter(x => isUnder(x, c));
  // Cut wherever one below begins or ends, so that each piece has the same takes from end to end
  const cuts = [c.start];
  for (const b of [...under.flatMap(x => [x.start, endOf(x)]).sort((a, b) => a - b), endOf(c)]) {
    if (b - cuts[cuts.length - 1] < LEAST) continue;
    if (endOf(c) - b >= LEAST) cuts.push(b);
  }
  cuts.push(endOf(c));
  const pieces = cuts.slice(1).flatMap((to, i) => {
    const from = cuts[i], [piece] = clipWithin(c, { from, to }, s, t);
    if (!piece) return [];
    const here = under.filter(x => Math.min(endOf(x), to) - Math.max(x.start, from) >= LEAST);
    return [isAudioClip(piece) ? overRecordings(piece, here.filter(isAudioClip), above) : overNotes(s, t, piece, here, above)];
  });
  const rest = (x: Clip) => named(x.id, [...clipWithin(x, { from: 0, to: c.start }, s, t), ...clipWithin(x, { from: endOf(c), to: Infinity }, s, t)].filter(p => p.length >= LEAST));
  return { ...t, clips: t.clips.flatMap(x => (x === c ? named(c.id, pieces) : under.includes(x) ? rest(x) : [x])) };
}

/**
 * The song with clips laid over those of their kind that they overlap on their track: there they become takes of one clip, of which the one on top plays, and
 * what lay beside it stays as it was. Repeating ones are written out round by round where they meet.
 */
export const stackTakes = (s: Song, top: readonly string[]): Song => layTake(s, top);

/** The same with a place in the order of the takes: after those above, by their keys (core/takeRows.ts), or last. */
export function layTake(s: Song, top: readonly string[], above?: ReadonlySet<string>): Song {
  let changed = false;
  const tracks = s.tracks.map(t => {
    const out = writtenOut(s, t, top), after = out.top.reduce((x, id) => laidOver(s, x, id, out.top, above), out.track);
    if (after !== t) changed = true;
    return after;
  });
  return changed ? { ...s, tracks } : s;
}

/** The song with the clips of a new take on a track, laid over the clips there. */
export const putTake = (s: Song, trackId: string, clips: readonly Clip[]): Song =>
  stackTakes(clips.reduce((x, c) => putClip(x, trackId, c), s), clips.map(c => c.id));

/**
 * The song without what these clips play. Where another take lies under it, that comes back in its place, and is one clip again with the parts
 * of it beside; a clip with nothing under it goes.
 */
export const removePlaying = (s: Song, ids: readonly string[]): Song => droppingTakes(s, ids, withoutPlaying);

/** The song with these clips after some of their takes are gone, as `left` says, and as one again with the parts of the same recording beside; undefined takes the clip away. */
export function droppingTakes(s: Song, ids: readonly string[], left: (c: Clip) => Clip | undefined): Song {
  let changed = false;
  const tracks = s.tracks.map(t => {
    const gone = t.clips.filter(c => ids.includes(c.id));
    if (!gone.length) return t;
    changed = true;
    const clips = t.clips.flatMap(c => (gone.includes(c) ? left(c) ?? [] : [c]));
    const beside = gone.filter(hasUnder);
    return { ...t, clips: rejoin(clips, c => holds(c) && beside.some(g => c.start <= endOf(g) + HAIR && endOf(c) >= g.start - HAIR)) };
  });
  return changed ? { ...s, tracks } : s;
}

/** Whether a clip goes on exactly where another ends, with the same takes at the same places and the same one playing, so that the two can be one. */
function isRestOf(a: Clip, b: Clip): boolean {
  if (!isAudioClip(a) || !isAudioClip(b)) return goesOnFrom(a, b);
  if (!holds(a) || !holds(b) || !near(endOf(a), b.start) || a.audio.fadeOut || b.audio.fadeIn || choiceNow(a.audio) !== choiceNow(b.audio) || choiceCount(a.audio) !== choiceCount(b.audio) || a.audio.rounds?.now !== b.audio.rounds?.now) return false;
  const by = b.start + b.audio.at - (a.start + a.audio.at), one = takesIn(a.audio), two = takesIn(b.audio);
  return one.length === two.length && one.every((t, i) => sameTake(t, { ...two[i], off: two[i].off + by }) && (t.gain ?? 1) === (two[i].gain ?? 1) && sameLine(t.levels, two[i].levels));
}

/** Clips with those put together that go on into each other exactly, as the parts of one that was split do. of: which are looked at. */
export function rejoin(clips: readonly Clip[], of: (c: Clip) => boolean = () => true): Clip[] {
  const gone = new Set<Clip>(), longer = new Map<Clip, Clip>();
  const nearby = clips.filter(of).sort((a, b) => a.start - b.start);
  let last = nearby[0];
  for (const c of nearby.slice(1)) {
    const now = longer.get(last) ?? last;
    if (!isRestOf(now, c)) { last = c; continue; }
    const { fadeOut } = c.audio ?? {};
    longer.set(last, !now.audio ? joinedClips(now, c) : { ...now, length: endOf(c) - now.start, audio: { ...now.audio!, ...(fadeOut ? { fadeOut } : {}) } });
    gone.add(c);
  }
  return clips.filter(c => !gone.has(c)).map(c => longer.get(c) ?? c);
}

/** Which choice of a clip is meant: the same number in all, or what a function says, undefined for none. */
export type TakeAt = (c: Clip) => number | undefined;

/** The clips of a track changed in a stretch: each is cut at the ends of it, and change gives what becomes of the part between. whole: a repeating clip changes as a whole. */
function inStretch(s: Song, trackId: string, which: TakeAt, { from, to }: { from: number; to: number }, change: (c: Clip, k: number) => Clip | undefined, { whole, joins }: { whole: boolean; joins(c: Clip): boolean }): Song {
  const t = s.tracks.find(x => x.id === trackId);
  if (!t) return s;
  let changed = false;
  const clips = t.clips.flatMap(c => {
    const k = which(c);
    if (k === undefined || k >= takeCount(c) || change(c, k) === c || c.start >= to || endOf(c) <= from) return [c];
    const lo = from - c.start < LEAST ? c.start : from, hi = endOf(c) - to < LEAST ? endOf(c) : to;
    if (hi - lo < LEAST) return [c];
    changed = true;
    if ((whole && c.loop) || (lo === c.start && hi === endOf(c))) return change(c, k) ?? [];
    const part = (a: number, b: number) => (b > a ? clipWithin(c, { from: a, to: b }, s, t) : []);
    return named(c.id, [...part(c.start, lo), ...part(lo, hi).flatMap(x => change(x, k) ?? []), ...part(hi, endOf(c))]);
  });
  const nearby = (c: Clip) => c.start <= to + HAIR && endOf(c) >= from - HAIR;
  return changed ? { ...s, tracks: s.tracks.map(x => (x === t ? { ...t, clips: rejoin(clips, c => holds(c) && nearby(c) && joins(c)) } : x)) } : s;
}

/**
 * The song with take k playing on a track from one beat to another, in every clip there that has so many. Clips are cut at the ends of the
 * stretch, and pieces that play the same take again become one. A repeating clip changes as a whole.
 */
export const pickTake = (s: Song, trackId: string, k: number | TakeAt, range: { from: number; to: number }): Song =>
  inStretch(s, trackId, typeof k === 'number' ? () => k : k, range, withChoice, { whole: true, joins: c => takeCount(c) > 1 });

/** The song without a take from one beat to another. Its parts beside that stay, and in it the other takes; where there is none, nothing is left. */
export const withoutTake = (s: Song, trackId: string, which: TakeAt, range: { from: number; to: number }): Song =>
  inStretch(s, trackId, which, range, withoutChoice, { whole: false, joins: () => true });

/** A track's clips near a stretch put together again where parts of the same takes meet. */
export const rejoinedIn = (s: Song, trackId: string, { from, to }: { from: number; to: number }): Song =>
  ({ ...s, tracks: s.tracks.map(t => (t.id === trackId ? { ...t, clips: rejoin(t.clips, c => holds(c) && c.start <= to + HAIR && endOf(c) >= from - HAIR) } : t)) });
