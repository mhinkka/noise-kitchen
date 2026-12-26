// Making one good take of several: laying a new recording over those at the same place, so that they become takes to choose from, and picking
// which take plays in a stretch of the song, for which clips are cut and put together again as needed. Pure rules; ui/tracks/takeRows.tsx
// shows the takes under each other. See decision 104.
import { isAudioClip, type AudioClip } from './audioClips';
import { clipWithin } from './clipCut';
import { uid } from './patch';
import { putClip, type Clip, type Song, type Track } from './song';
import { choiceCount, choiceNow, takesIn, withChoice, withTakes, type SpareTake } from './takeChoices';
import { sameFollow } from './takeFollow';
import { sameLine } from './takeLines';

/** The shortest piece worth making, in beats: takes that only touch are left alone, and a pick this near the end of a clip goes up to it. */
const LEAST = 1 / 8;
/** Slack for comparing beats. */
const HAIR = 1e-4;

const endOf = (c: Clip) => c.start + c.length;
const near = (a: number, b: number) => Math.abs(a - b) < HAIR;
/** Whether a clip can hold takes: a recording that does not repeat, as its rounds would each need their own. */
const holds = (c: Clip): c is AudioClip => isAudioClip(c) && !c.loop;
const meet = (a: Clip, b: Clip) => Math.min(endOf(a), endOf(b)) - Math.max(a.start, b.start) >= LEAST;
/** Whether two are stretched alike: the parts of a split recording have the same paces, or, once read back, equal ones. */
const samePaces = (a: SpareTake['paces'], b: SpareTake['paces']) => a === b || (a?.length === b?.length && !!a?.every((p, i) => p.beat === b![i].beat && p.bpm === b![i].bpm));
const sameTake = (a: SpareTake, b: SpareTake) => a.sample === b.sample && a.bpm === b.bpm && samePaces(a.paces, b.paces) && a.semis === b.semis && a.back === b.back && sameLine(a.bends, b.bends) && sameFollow(a.follow, b.follow) && near(a.off, b.off);

/** Some clips of a track in place of one, the first of them under its id, so that what is selected or open stays so. */
const named = (id: string, parts: readonly Clip[]) => parts.map((p, i) => ({ ...p, id: i ? uid('clip') : id }));

/** Whether some recordings on top lie over others that can become takes with them. */
export const canStack = (s: Song, top: readonly string[]) =>
  s.tracks.some(t => t.clips.some(c => top.includes(c.id) && holds(c) && t.clips.some(x => holds(x) && !top.includes(x.id) && meet(x, c))));

/** A track with one of its recordings laid over the others there. over: those on top with it, which stay as they are. */
function laidOver(s: Song, t: Track, id: string, over: readonly string[]): Track {
  const c = t.clips.find(x => x.id === id);
  if (!c || !holds(c)) return t;
  const under = t.clips.filter((x): x is AudioClip => holds(x) && !over.includes(x.id) && meet(x, c));
  if (!under.length) return t;
  // Cut wherever one below begins or ends, so that each piece has the same takes from end to end
  const cuts = [c.start];
  for (const b of [...under.flatMap(x => [x.start, endOf(x)]).sort((a, b) => a - b), endOf(c)]) {
    if (b - cuts[cuts.length - 1] < LEAST) continue;
    if (endOf(c) - b >= LEAST) cuts.push(b);
  }
  cuts.push(endOf(c));
  const pieces = cuts.slice(1).flatMap((to, i) => {
    const from = cuts[i], [piece] = clipWithin(c, { from, to }, s, t);
    if (!piece?.audio) return [];
    const at = piece.start + piece.audio.at, all: SpareTake[] = [];
    for (const x of under) {
      if (Math.min(endOf(x), to) - Math.max(x.start, from) < LEAST) continue;
      for (const take of takesIn(x.audio)) {
        const placed = { ...take, off: x.start + x.audio.at + take.off - at };
        if (!all.some(o => sameTake(o, placed))) all.push(placed);
      }
    }
    const own = takesIn(piece.audio), now = piece.audio.spares?.now ?? 0, older = all.filter(o => !own.some(x => sameTake(x, o)));
    return [{ ...piece, audio: withTakes(piece.audio, [...older, ...own], older.length + now) }];
  });
  const rest = (x: Clip) => named(x.id, [...clipWithin(x, { from: 0, to: c.start }, s, t), ...clipWithin(x, { from: endOf(c), to: Infinity }, s, t)].filter(p => p.length >= LEAST));
  return { ...t, clips: t.clips.flatMap(x => (x === c ? named(c.id, pieces) : under.includes(x as AudioClip) ? rest(x) : [x])) };
}

/**
 * The song with recordings laid over those they overlap on their track: there they become takes of one clip, of which the one on top plays, and
 * what lay beside it stays as it was. Clips that repeat, and notes, are left alone.
 */
export function stackTakes(s: Song, top: readonly string[]): Song {
  let changed = false;
  const tracks = s.tracks.map(t => {
    const after = top.reduce((x, id) => laidOver(s, x, id, top), t);
    if (after !== t) changed = true;
    return after;
  });
  return changed ? { ...s, tracks } : s;
}

/** The song with the clips of a new take on a track, laid over the recordings there. */
export const putTake = (s: Song, trackId: string, clips: readonly Clip[]): Song =>
  stackTakes(clips.reduce((x, c) => putClip(x, trackId, c), s), clips.map(c => c.id));

/** Whether a clip goes on exactly where another ends, with the same takes at the same places and the same one playing, so that the two can be one. */
function isRestOf(a: Clip, b: Clip): boolean {
  if (!holds(a) || !holds(b) || !near(endOf(a), b.start) || a.audio.fadeOut || b.audio.fadeIn || choiceNow(a.audio) !== choiceNow(b.audio)) return false;
  const by = b.start + b.audio.at - (a.start + a.audio.at), one = takesIn(a.audio), two = takesIn(b.audio);
  return one.length === two.length && one.every((t, i) => sameTake(t, { ...two[i], off: two[i].off + by }) && (t.gain ?? 1) === (two[i].gain ?? 1) && sameLine(t.levels, two[i].levels));
}

/** The clips of a track with those put together that go on into each other, where both have takes to choose from and touch a stretch. */
function together(clips: readonly Clip[], from: number, to: number): Clip[] {
  return rejoin(clips, c => holds(c) && choiceCount(c.audio) > 1 && c.start <= to + HAIR && endOf(c) >= from - HAIR);
}

/** Clips with those put together that go on into each other exactly, as the parts of one that was split do. of: which are looked at. */
export function rejoin(clips: readonly Clip[], of: (c: Clip) => boolean = () => true): Clip[] {
  const gone = new Set<Clip>(), longer = new Map<Clip, Clip>();
  const nearby = clips.filter(of).sort((a, b) => a.start - b.start);
  let last = nearby[0];
  for (const c of nearby.slice(1)) {
    const now = longer.get(last) ?? last;
    if (!isRestOf(now, c)) { last = c; continue; }
    const { fadeOut } = c.audio!;
    longer.set(last, { ...now, length: endOf(c) - now.start, audio: { ...now.audio!, ...(fadeOut ? { fadeOut } : {}) } });
    gone.add(c);
  }
  return clips.filter(c => !gone.has(c)).map(c => longer.get(c) ?? c);
}

/**
 * The song with take k playing on a track from one beat to another, in every clip there that has so many. Clips are cut at the ends of the
 * stretch, and pieces that play the same take again become one. A repeating clip changes as a whole.
 */
export function pickTake(s: Song, trackId: string, k: number, { from, to }: { from: number; to: number }): Song {
  const t = s.tracks.find(x => x.id === trackId);
  if (!t) return s;
  let changed = false;
  const clips = t.clips.flatMap(c => {
    if (!isAudioClip(c) || k >= choiceCount(c.audio) || k === choiceNow(c.audio) || c.start >= to || endOf(c) <= from) return [c];
    const lo = from - c.start < LEAST ? c.start : from, hi = endOf(c) - to < LEAST ? endOf(c) : to;
    if (hi - lo < LEAST) return [c];
    changed = true;
    if (c.loop || (lo === c.start && hi === endOf(c))) return [withChoice(c, k)];
    const part = (a: number, b: number) => (b > a ? clipWithin(c, { from: a, to: b }, s, t) : []);
    return named(c.id, [...part(c.start, lo), ...part(lo, hi).map(x => withChoice(x, k)), ...part(hi, endOf(c))]);
  });
  return changed ? { ...s, tracks: s.tracks.map(x => (x === t ? { ...t, clips: together(clips, from, to) } : x)) } : s;
}
