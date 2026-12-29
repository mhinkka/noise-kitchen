// The takes a clip can choose from: the rounds of a recording made over a loop, and other recordings that lie at the same place, of which one
// plays. The others are kept in the clip (AudioTake.spares), so that cutting, moving and copying it takes them along. Here is what they are
// and changing which one plays, for clips of notes too, whose takes are kept otherwise (core/noteTakes.ts); laying takes over each other and picking parts of them are in core/takePicking.ts. Pure rules. See decisions 104 and 225.
import type { AudioTake } from './audioClips';
import { identified, noteTakesIn, withNoteTakes } from './noteTakes';
import type { Clip } from './song';
import { isWhole, roundsLeft, withoutRound, withRound } from './takeRounds';

/** A recording that lies under the one that plays. off: how many beats later than that one's `at` its own is. */
export type SpareTake = Pick<AudioTake, 'sample' | 'secs' | 'gain' | 'levels' | 'bends' | 'follow' | 'rounds' | 'bpm' | 'paces' | 'semis' | 'back'> & { off: number };

/** The recordings beside the one that plays, from the oldest, and which place that one has among them. */
export interface Spares { now: number; others: readonly SpareTake[] }

/** The most recordings kept in one clip, and the furthest that two of them begin from each other, in beats. */
const MAX_TAKES = 100, FURTHEST = 1e5;

/** What a recording is, apart from where it lies in the clip and how the clip fades. */
function soundOf({ sample, secs, gain, levels, bends, follow, rounds, bpm, paces, semis, back }: AudioTake | SpareTake): Omit<SpareTake, 'off'> {
  return { sample, secs, ...(gain !== undefined ? { gain } : {}), ...(levels ? { levels } : {}), ...(bends ? { bends } : {}), ...(follow ? { follow } : {}), ...(rounds ? { rounds } : {}), ...(bpm ? { bpm } : {}), ...(paces ? { paces } : {}), ...(semis ? { semis } : {}), ...(back ? { back } : {}) };
}

/** The other takes of a clip read back from storage, or undefined if there are none. read: checks one as it does the take that plays. */
export function sanitizeSpares(x: unknown, read: (x: unknown) => AudioTake | null): Spares | undefined {
  const r = x as { now?: unknown; others?: unknown } | null;
  if (!r || typeof r !== 'object' || !Array.isArray(r.others)) return undefined;
  const others = r.others.slice(0, MAX_TAKES - 1).flatMap((o: unknown): SpareTake[] => {
    const take = read(o), off = (o as { off?: unknown } | null)?.off;
    return take ? [{ ...soundOf(take), off: typeof off === 'number' && Math.abs(off) <= FURTHEST ? off : 0 }] : [];
  });
  return others.length ? { now: Number.isInteger(r.now) ? Math.max(0, Math.min(others.length, r.now as number)) : others.length, others } : undefined;
}

/** All recordings of a clip, from the oldest, each with how many beats later than the one that plays it is. */
export function takesIn(a: AudioTake): SpareTake[] {
  const own = { ...soundOf(a), off: 0 };
  return a.spares ? [...a.spares.others.slice(0, a.spares.now), own, ...a.spares.others.slice(a.spares.now)] : [own];
}

/** A recording with these to choose from, the one at `now` playing; `at` stays that of the first sound of whichever plays. */
export function withTakes(a: AudioTake, all: readonly SpareTake[], now: number): AudioTake {
  const { spares: _was, gain: _gain, levels: _levels, bends: _bends, follow: _follow, rounds: _rounds, bpm: _bpm, paces: _paces, semis: _semis, back: _back, ...clip } = a, { off, ...own } = all[now];
  const others = all.filter((_, i) => i !== now).map(t => ({ ...t, off: tidy(t.off - off) }));
  return { ...clip, ...own, at: tidy(a.at + off), ...(others.length ? { spares: { now, others } } : {}) };
}
const tidy = (beats: number) => Math.round(beats * 1e6) / 1e6;

/** A recording that begins at another beat of its clip, while the others stay where they are. */
export const startingAt = (a: AudioTake, at: number): AudioTake =>
  ({ ...a, at, ...(a.spares ? { spares: { ...a.spares, others: a.spares.others.map(t => ({ ...t, off: tidy(t.off + a.at - at) })) } } : {}) });

/** One thing a clip can play: a recording, and which of its rounds if it has any. */
export interface TakeChoice { take: number; round?: number }

/** All that a clip can play, from the oldest: each recording, or each of its rounds. */
export const choicesOf = (a: AudioTake): TakeChoice[] =>
  takesIn(a).flatMap((t, take) => (t.rounds ? roundsLeft(t.rounds).map(round => ({ take, round })) : [{ take }]));

/** How many choices a clip has; 1 when there is nothing to choose. */
export const choiceCount = (a: AudioTake) => [a, ...(a.spares?.others ?? [])].reduce((n, t) => n + countOf(t), 0);
const countOf = ({ rounds }: Pick<AudioTake, 'rounds'>) => (rounds ? rounds.kept?.length ?? rounds.count : 1);

/** Which of them plays. */
export const choiceNow = (a: AudioTake) => (a.spares?.others.slice(0, a.spares.now) ?? []).reduce((n, t) => n + countOf(t), 0) + (a.rounds ? roundsLeft(a.rounds).indexOf(a.rounds.now) : 0);

/** How many takes a clip of either kind has to choose from; 1 when there is nothing to choose. */
export const takeCount = (c: Clip) => (c.audio ? choiceCount(c.audio) : (c.takes?.others.length ?? 0) + 1);
/** Which of them plays. */
export const takeNow = (c: Clip) => (c.audio ? choiceNow(c.audio) : c.takes?.now ?? 0);

/** Whether another take lies under the one that plays, which comes back once that is deleted. */
export const hasUnder = (c: Clip) => !!(c.audio?.spares || c.takes?.others.length);

/** Whether a choice is only a part of a round, begun in the middle of it or broken off. */
export function isPart(a: AudioTake, k: number): boolean {
  const pick = choicesOf(a)[k], t = pick && takesIn(a)[pick.take];
  return !!t?.rounds && pick.round !== undefined && !isWhole(t.rounds, pick.round, t.secs);
}

/** A clip that plays another of its choices, in the same place; one without that choice as it is. */
export function withChoice(c: Clip, k: number): Clip {
  if (k === takeNow(c)) return c;
  if (!c.audio) return k >= 0 && k < takeCount(c) ? withNoteTakes(c, noteTakesIn(c), k) : c;
  const pick = choicesOf(c.audio)[k];
  if (!pick) return c;
  const at = c.audio.spares?.now ?? 0, there = pick.take === at ? c : { ...c, audio: withTakes(c.audio, takesIn(c.audio), pick.take) };
  return pick.round === undefined ? there : withRound(there, pick.round);
}

/** A clip without the recording that plays, and its rounds, or without the notes that play: the one before it plays again, or else the next. undefined where there is no other. Its fades were for the one that is gone. */
export function withoutPlaying(c: Clip): Clip | undefined {
  if (!c.audio) return withoutChoice(c, takeNow(c));
  const { audio } = c, now = audio.spares?.now;
  if (now === undefined) return undefined;
  const { fadeIn: _in, fadeOut: _out, spares, ...next } = withTakes(audio, takesIn(audio), now ? now - 1 : 1), place = Math.max(0, now - 1);
  const others = spares!.others.filter((_, i) => i !== place);
  return { ...c, audio: { ...next, ...(others.length ? { spares: { now: place, others } } : {}) } };
}

/** A clip without one of its choices; if that is the one that plays, the one before it does, or else the next. undefined where it has no other. */
export function withoutChoice(c: Clip, k: number): Clip | undefined {
  if (takeCount(c) < 2) return undefined;
  if (!c.audio) {
    const all = noteTakesIn(c), now = takeNow(c);
    return all[k] ? withNoteTakes(c, all.filter((_, i) => i !== k), k > now ? now : Math.max(0, now - 1)) : c;
  }
  const pick = choicesOf(c.audio)[k];
  if (!pick) return c;
  // The one that takes its place plays first, so that only one that does not play is ever taken out
  const { audio } = choiceNow(c.audio) === k ? withChoice(c, k ? k - 1 : 1) : c, now = audio!.spares?.now ?? 0;
  const all = takesIn(audio!).map((t, i) => {
    if (i !== pick.take) return t;
    const rounds = pick.round === undefined || !t.rounds ? undefined : withoutRound(t.rounds, pick.round);
    return rounds && { ...t, rounds };
  });
  return { ...c, audio: withTakes(audio!, all.filter(t => !!t), now - (now > pick.take && !all[pick.take] ? 1 : 0)) };
}

/** A clip that can only play what it plays now: neither other takes nor other rounds. The recordings stay among the samples. */
export function withoutOthers(c: Clip): Clip {
  if (!c.audio) return takeCount(c) < 2 ? c : { ...c, takes: { id: identified(c).takes!.id, now: 0, others: [] } };
  const { audio, ...rest } = withoutSpares(c);
  if (!audio || choiceCount(c.audio!) < 2) return c;
  return { ...rest, audio: audio.rounds ? { ...audio, rounds: { ...audio.rounds, kept: [audio.rounds.now] } } : audio };
}

/** A clip that keeps only the recording that plays, with its rounds. The others stay among the samples. */
export function withoutSpares(c: Clip): Clip {
  if (!c.audio?.spares) return c;
  const { spares: _gone, ...audio } = c.audio;
  return { ...c, audio };
}

/** The samples a clip needs: that of the recording that plays first, then of those it could play. */
export const clipSamples = (c: Pick<Clip, 'audio'>): string[] =>
  (c.audio ? [...new Set([c.audio.sample, ...(c.audio.spares?.others ?? []).map(t => t.sample)])] : []);
