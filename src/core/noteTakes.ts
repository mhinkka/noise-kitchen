// The takes of a clip of notes: other notes for the same place, of which one set plays. What plays stays in the clip's own fields, so that whatever plays,
// shows or exports a clip need not know of the others (Clip.takes). A take has an id, by which its parts are known once it was cut. Pure rules;
// core/takeChoices.ts has the same for clips of either kind. See decision 225.
import { chordAt } from './chords';
import { shiftFollow, type Follow } from './chordFollow';
import { LANE_KINDS, LANES, valueAt, withLane, type LanePoint } from './lanes';
import { uid } from './patch';
import type { Clip, Note } from './song';

/** What a take holds: the lanes and the chords followed belong to its notes. The place, the length, the repeat and the link are the clip's. */
export type TakeNotes = Pick<Clip, 'notes' | 'lanes' | 'follow'>;
/** A take beside the one that plays. */
export type NoteTake = TakeNotes & { id: string };
/** The takes beside the one that plays, from the oldest, which place that one has among them, and its id. Without others it only tells which take the clip is a part of. */
export interface NoteTakes { id: string; now: number; others: readonly NoteTake[] }

/** The most takes kept in one clip, and the longest id. */
const MAX_TAKES = 100, MAX_ID = 60;
/** Slack for comparing beats. */
const HAIR = 1e-4;
const near = (a: number, b: number) => Math.abs(a - b) < HAIR;
const tidy = (beat: number) => Math.round(beat * 1e6) / 1e6;

const contentOf = ({ notes, lanes, follow }: TakeNotes): TakeNotes => ({ notes, ...(lanes ? { lanes } : {}), ...(follow ? { follow } : {}) });
/** A clip with other contents, and nothing but them. */
export const holding = ({ notes: _notes, lanes: _lanes, follow: _follow, takes: _takes, ...place }: Clip, content: TakeNotes): Clip => ({ ...place, ...contentOf(content) });

/** The other takes read back from storage, or undefined if there are none. read: checks the contents of one as those of the clip. */
export function sanitizeNoteTakes(x: unknown, read: (x: object) => TakeNotes): NoteTakes | undefined {
  const r = x as { id?: unknown; now?: unknown; others?: unknown } | null, isId = (id: unknown): id is string => typeof id === 'string' && !!id && id.length <= MAX_ID;
  if (!r || typeof r !== 'object' || !isId(r.id) || !Array.isArray(r.others)) return undefined;
  const ids = new Set([r.id]);
  const others = r.others.slice(0, MAX_TAKES - 1).flatMap((o: unknown): NoteTake[] => {
    const id = (o as { id?: unknown } | null)?.id;
    if (!isId(id) || ids.has(id)) return [];
    ids.add(id);
    return [{ ...contentOf(read(o as object)), id }];
  });
  return { id: r.id, now: Number.isInteger(r.now) ? Math.max(0, Math.min(others.length, r.now as number)) : others.length, others };
}

/** A clip of notes that knows which take it is of, so that its parts still do after it was cut. */
export const identified = (c: Clip): Clip => (c.takes ? c : { ...c, takes: { id: uid('take'), now: 0, others: [] } });

/** All takes of a clip of notes, from the oldest. */
export function noteTakesIn(c: Clip): NoteTake[] {
  const own = { ...contentOf(c), id: c.takes?.id ?? '' }, { now = 0, others = [] } = c.takes ?? {};
  return [...others.slice(0, now), own, ...others.slice(now)];
}

/** A clip with these takes to choose from, the one at `now` playing. */
export const withNoteTakes = (c: Clip, all: readonly NoteTake[], now: number): Clip =>
  ({ ...holding(c, all[now]), takes: { id: all[now].id, now, others: all.filter((_, i) => i !== now) } });

/** A clip with nothing but the notes that play. */
export const playingOnly = (c: Clip): Clip => { if (!c.takes) return c; const { takes: _takes, ...rest } = c; return rest; };

/** A clip with a change made to every take of it, such as of its place. fn gets a clip that plays the take, and may change its place alike each time. */
export function everyTake(c: Clip, fn: (c: Clip) => Clip): Clip {
  const { takes } = c;
  if (!takes) return fn(c);
  const own = playingOnly(c), out = fn(own);
  const others = takes.others.map((o): NoteTake => { const was = holding(c, o), now = fn(was); return now === was ? o : { ...contentOf(now), id: o.id }; });
  return out === own && others.every((o, i) => o === takes.others[i]) ? c : { ...out, takes: { ...takes, others } };
}

/** A clip that plays a new take, after those it has: a copy of the notes that play, or empty. One with too many as it is. */
export function withNewTake(c: Clip, empty: boolean): Clip {
  if (c.audio || (c.takes?.others.length ?? 0) >= MAX_TAKES - 1) return c;
  const all = noteTakesIn(identified(c));
  return withNoteTakes(c, [...all, { ...(empty ? { notes: [], ...(c.follow ? { follow: c.follow } : {}) } : contentOf(c)), id: uid('take') }], all.length);
}

/** For copies made together: gives takes new ids, the same for the parts of one, so that a copy is not taken for a part of what it was made from. */
export function freshTakes(): (c: Clip) => Clip {
  const ids = new Map<string, string>(), fresh = (id: string) => { if (!ids.has(id)) ids.set(id, uid('take')); return ids.get(id)!; };
  return c => (c.takes ? { ...c, takes: { ...c.takes, id: fresh(c.takes.id), others: c.takes.others.map(o => ({ ...o, id: fresh(o.id) })) } } : c);
}

// ---------------------------------------------------------------------------------------------------
// Putting the parts of takes together again

/** The notes of two parts as one: those before the cut from the first, those after it from the second. A note that only started again at the cut is one again. */
function joinedNotes(a: readonly Note[], b: readonly Note[], at: number): Note[] {
  const moved = b.map(n => ({ ...n, start: tidy(n.start + at) })), late = moved.filter(n => n.start >= at - HAIR), early = moved.filter(n => n.start < at - HAIR), one = new Set<Note>();
  const first = a.filter(n => n.start < at - HAIR).map(n => {
    const end = n.start + n.length;
    if (end <= at + HAIR) return n;
    const again = late.find(x => x.pitch === n.pitch && near(x.start, at) && near(x.start + x.length, end));
    if (again) one.add(again);
    // Too little of it was left for it to start again
    return again || early.some(x => x.pitch === n.pitch && near(x.start, n.start) && near(x.start + x.length, end)) ? n : { ...n, length: tidy(at - n.start) };
  });
  const all = [...first, ...late.filter(n => !one.has(n))], text = (n: Note) => `${n.pitch}|${n.start.toFixed(4)}|${n.length.toFixed(4)}|${n.vel}`, had = new Set(a.map(text));
  // What was only cut is what it was, in its order, so that linked clips see no change
  return all.length === a.length && all.every(n => had.has(text(n))) ? [...a] : all;
}

function joinedFollow(a: Follow | undefined, b: Follow | undefined, at: number): Follow | undefined {
  if (!a || !b) return undefined;
  const { over } = shiftFollow(b, -at), there = chordAt(over, at + HAIR), before = a.over.filter(c => c.beat < at - HAIR), last = before[before.length - 1];
  const goesOn = !there || (last && last.root === there.root && last.kind === there.kind && last.bass === there.bass);
  return { ...a, over: [...before, ...(goesOn ? [] : [{ ...there, beat: at }]), ...over.filter(c => c.beat > at + HAIR)] };
}

/** Two contents one after the other as one, the second starting `at` beats in. */
function joinedContent(a: NoteTake, b: NoteTake, at: number, place: Clip): NoteTake {
  const follow = joinedFollow(a.follow, b.follow, at);
  const one = LANE_KINDS.reduce<Clip>((c, k) => {
    const first = a.lanes?.[k], second = b.lanes?.[k], { rest } = LANES[k];
    if (!first && !second) return c;
    const after = (second ?? []).filter(p => p[0] > HAIR).map((p): LanePoint => [tidy(p[0] + at), p[1]]);
    return withLane(c, k, [...(first ?? []).filter(p => p[0] < at - HAIR), [at, valueAt(second ?? [], 0, rest)], ...after]);
  }, holding(place, { notes: joinedNotes(a.notes, b.notes, at), ...(follow ? { follow } : {}) }));
  return { ...contentOf(one), id: a.id };
}

/** Whether a clip of notes goes on right where another ends, with parts of the same takes, the same one playing. Linked ones are clips of their own, as their contents belong to several. */
export function goesOnFrom(a: Clip, b: Clip): boolean {
  if (!a.takes || !b.takes || a.loop || b.loop || b.link || a.takes.now !== b.takes.now || !near(a.start + a.length, b.start)) return false;
  const one = noteTakesIn(a), two = noteTakesIn(b);
  return one.length === two.length && one.every((t, i) => t.id === two[i].id && t.follow?.way === two[i].follow?.way && JSON.stringify(t.follow?.key) === JSON.stringify(two[i].follow?.key));
}

/** Such two as one clip, which plays what they did. */
export function joinedClips(a: Clip, b: Clip): Clip {
  const two = noteTakesIn(b), all = noteTakesIn(a).map((t, i) => joinedContent(t, two[i], a.length, a));
  const one = { ...withNoteTakes(a, all, a.takes!.now), length: tidy(b.start + b.length - a.start) };
  // What it shares with others is changed only if nothing is
  if (!a.link || JSON.stringify(noteTakesIn(one)) === JSON.stringify(noteTakesIn(a))) return one;
  const { link: _link, ...rest } = one;
  return rest;
}
