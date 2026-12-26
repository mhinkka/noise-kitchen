// Painting the volume and the pitch along recordings on the timeline: from places in the song to seconds of the recording and back, whichever way and however fast
// it plays. Every round of a repeating clip plays the same, so painting one paints all. Pure rules; the lines themselves are core/takeLines.ts, and
// ui/recording/pieceStrip.tsx is where the user paints. See decision 138.
import { goesOn, isAudioClip, type AudioClip } from './audioClips';
import { paceOf } from './audioTime';
import type { Harmony } from './chordFollow';
import type { Clip } from './song';
import { heardTake } from './takeFollow';
import { beatsIn, secondsBetween, type Tempo } from './songTime';
import { LINES, lineValue, MAX_TAKE_POINTS, paintedOver, sameLine, thinned, type LineKind, type TakeLine, type TakePoint } from './takeLines';
import { firstSound } from './takeRounds';

/** A place on the strip: a beat of the song, and how far down it is, from 0 at the top to 1 (LINES). */
export interface Spot { beat: number; down: number }

const HAIR = 1e-9;
/** How far a line may go up or down in one straight step of the gain, as a part of the height: the height is bent and the gain is not. */
const STEP = 0.03;

/** One round of a clip in which its recording sounds: from which beat to which, and the seconds of the sample there. */
export interface Round { from: number; to: number; secsAt(beat: number): number; beatAt(secs: number): number }

/** The rounds of a clip that sound between two beats. */
export function roundsOf(c: AudioClip, t: Tempo, from: number, to: number): Round[] {
  const size = c.loop ?? c.length, end = c.start + c.length, out: Round[] = [], { secs, back } = c.audio;
  for (let k = Math.max(0, Math.floor((from - c.start) / size)); c.start + k * size < Math.min(end, to) - HAIR; k++) {
    const start = c.start + k * size, first = firstSound(t, start, c.audio), pace = paceOf(t, c.audio, first);
    const a = Math.max(start, first), b = Math.min(start + size, end, first + beatsIn(pace, first, secs));
    if (b - a <= HAIR || b <= from) continue;
    // Backwards, a place is counted from the other end
    const turned = (s: number) => (back ? secs - s : s);
    out.push({ from: a, to: b, secsAt: beat => turned(secondsBetween(pace, first, beat)), beatAt: s => first + beatsIn(pace, first, Math.max(0, turned(s))) });
  }
  return out;
}

const withLine = (c: AudioClip, kind: LineKind, line: TakeLine | undefined): AudioClip => {
  const { [kind]: _old, ...audio } = c.audio;
  return { ...c, audio: { ...audio, ...(line?.length ? { [kind]: line } : {}) } };
};

/** A clip painted with a straight line from one place of the song to another, where it sounds. */
export function painted(c: AudioClip, t: Tempo, a: Spot, b: Spot, kind: LineKind = 'levels'): AudioClip {
  const [p, q] = a.beat <= b.beat ? [a, b] : [b, a];
  if (q.beat - p.beat <= HAIR) return c;
  const downAt = (beat: number) => p.down + ((q.down - p.down) * (beat - p.beat)) / (q.beat - p.beat);
  return roundsOf(c, t, p.beat, q.beat).reduce((clip, r) => {
    const from = Math.max(r.from, p.beat), to = Math.min(r.to, q.beat);
    if (to - from <= HAIR) return clip;
    const n = Math.max(1, kind === 'levels' ? Math.ceil(Math.abs(downAt(to) - downAt(from)) / STEP) : 1);
    const over = Array.from({ length: n + 1 }, (_, i): TakePoint => { const beat = from + ((to - from) * i) / n; return [r.secsAt(beat), LINES[kind].valueOf(downAt(beat))]; });
    return withLine(clip, kind, paintedOver(clip.audio[kind], c.audio.back ? over.reverse() : over, c.audio.secs, kind));
  }, c);
}

/** The clips that play the same recording on, without a break, before and after one of them, and have the same painted: as the parts of one that was split. all: in the order they play. */
export function alongWith(c: AudioClip, all: readonly AudioClip[], kind: LineKind, t: Tempo): AudioClip[] {
  const at = all.indexOf(c), out: AudioClip[] = [], alike = (a: AudioClip, b: AudioClip) => a.audio.sample === b.audio.sample && sameLine(a.audio[kind], b.audio[kind]) && goesOn(a, b, t);
  for (let i = at; i > 0 && alike(all[i - 1], all[i]); i--) out.push(all[i - 1]);
  for (let i = at; i + 1 < all.length && alike(all[i], all[i + 1]); i++) out.push(all[i + 1]);
  return out;
}

/** The recordings of a track with a line put over what is painted on one of them, from its first moment to its last, also on those that go on with it as the parts of one. */
export function withLineOver(clips: readonly AudioClip[], c: AudioClip, over: TakeLine, kind: LineKind, t: Tempo): AudioClip[] {
  const line = paintedOver(c.audio[kind], over, c.audio.secs, kind), along = alongWith(c, [...clips].sort((p, q) => p.start - q.start), kind, t);
  return clips.map(x => (x === c || along.includes(x) ? withLine(x, kind, line) : x));
}

/**
 * Recordings of a track painted from one place to another. Where some overlap only one is: a selected one first, then the one that starts later.
 * Those that go on into each other as the parts of one keep the same line, also where they do not show it: so they still sound as one, and can be joined.
 */
export function paintedPieces(clips: readonly AudioClip[], selected: readonly string[], t: Tempo, a: Spot, b: Spot, kind: LineKind = 'levels'): AudioClip[] {
  const [p, q] = a.beat <= b.beat ? [a, b] : [b, a], downAt = (beat: number) => (q.beat > p.beat ? p.down + ((q.down - p.down) * (beat - p.beat)) / (q.beat - p.beat) : p.down);
  const first = [...clips].sort((x, y) => +selected.includes(y.id) - +selected.includes(x.id) || y.start - x.start), now = new Map(clips.map(c => [c.id, c]));
  let left = [{ from: p.beat, to: q.beat }];
  for (const { id } of first) {
    const c = now.get(id)!, end = c.start + c.length, mine = left.map(x => ({ from: Math.max(x.from, c.start), to: Math.min(x.to, end) })).filter(x => x.to - x.from > HAIR);
    if (!mine.length) continue;
    const drawn = mine.reduce((x, m) => painted(x, t, { beat: m.from, down: downAt(m.from) }, { beat: m.to, down: downAt(m.to) }, kind), c);
    if (drawn !== c) for (const x of [c, ...alongWith(c, [...now.values()].sort((p, q) => p.start - q.start), kind, t)]) now.set(x.id, withLine(x, kind, drawn.audio[kind]));
    left = left.flatMap(x => [{ from: x.from, to: Math.min(x.to, c.start) }, { from: Math.max(x.from, end), to: x.to }]).filter(x => x.to - x.from > HAIR);
  }
  return clips.map(c => now.get(c.id)!);
}

/** A clip whose line has only the points that matter, once a stroke has ended. One too long to keep is thinned by leaving out every other point. */
export function settledLine(c: AudioClip, kind: LineKind = 'levels'): AudioClip {
  const drawn = c.audio[kind];
  if (!drawn) return c;
  let line = thinned(drawn, kind);
  while (line && line.length > MAX_TAKE_POINTS) line = line.filter((_, i) => i % 2 === 0 || i === line!.length - 1);
  return withLine(c, kind, line);
}

/** A clip without what was painted; one without any as it is. */
export const withoutLine = (c: Clip, kind: LineKind): Clip => (isAudioClip(c) && c.audio[kind] ? withLine(c, kind, undefined) : c);

/** What clearing it did, for its undo step. */
export const clearedLine = (kind: LineKind, count: number) => `Cleared the painted ${LINES[kind].name} of ${count === 1 ? 'a recording' : 'recordings'}`;

/** The points of a clip's line where they lie in the song between two beats, with its ends: a row for each round that sounds. */
export function lineCorners(c: AudioClip, t: Tempo, from: number, to: number, kind: LineKind = 'levels'): { beat: number; value: number }[][] {
  const { back } = c.audio, line = c.audio[kind] ?? [[0, LINES[kind].rest]];
  return roundsOf(c, t, from, to).map(r => {
    const a = Math.max(r.from, from), b = Math.min(r.to, to), [low, high] = back ? [r.secsAt(b), r.secsAt(a)] : [r.secsAt(a), r.secsAt(b)];
    const ends = (beat: number, side: 'before' | 'after') => ({ beat, value: lineValue(line, r.secsAt(beat), back === (side === 'before') ? 'after' : 'before') });
    const inside = line.filter(p => p[0] > low && p[0] < high).map(([secs, value]) => ({ beat: r.beatAt(secs), value }));
    return [ends(a, 'after'), ...(back ? inside.reverse() : inside), ends(b, 'before')];
  });
}

/** The pitch along a clip that follows the chords, as painted and with what the chords add, in the same form as lineSpots: a row for each round, as each may have other chords. */
export function heardSpots(c: AudioClip, t: Tempo & Harmony, from: number, to: number): Spot[][] {
  const size = c.loop ?? c.length, { loop: _loop, ...once } = c, rounds = Math.ceil(c.length / size - HAIR);
  return Array.from({ length: rounds }, (_, k) => c.start + k * size).filter(start => start < to && start + size > from).flatMap(start => {
    const round = { ...once, start, length: Math.min(size, c.start + c.length - start) };
    return lineSpots({ ...round, audio: heardTake(c.audio, t, firstSound(t, start, c.audio), t) }, t, from, to, 'bends');
  });
}

/** The same line to be drawn, where a straight step of the gain is bent (lineOfGain). */
export const lineSpots = (c: AudioClip, t: Tempo, from: number, to: number, kind: LineKind = 'levels'): Spot[][] =>
  lineCorners(c, t, from, to, kind).map(all => all.flatMap((p, i): Spot[] => {
      const { downOf } = LINES[kind], down = downOf(p.value), was = all[i - 1];
      if (!was || p.beat - was.beat < HAIR) return [{ beat: p.beat, down }];
      const n = Math.max(1, Math.ceil(kind === 'levels' ? Math.abs(down - downOf(was.value)) / STEP : 1));
      return Array.from({ length: n }, (_, k) => { const x = (k + 1) / n; return { beat: was.beat + (p.beat - was.beat) * x, down: downOf(was.value + (p.value - was.value) * x) }; });
    }));
