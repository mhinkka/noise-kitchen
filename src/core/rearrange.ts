// Rearranging a song: cutting it into stretches and laying them end to end again, in another order, twice, or not at all. Moving,
// copying and deleting a part of the song, and putting empty bars in, are all this one deed. Clips, chords, tempo changes and lines
// go along with the beats they are on. Pure rules, which know nothing of sections. See decision 63.
import { mapLines, lineAt, stepped, type Line } from './automation';
import { chordAt, MAX_CHORDS, type ChordChange } from './chords';
import { chordsUnder, settled } from './chordFollow';
import { isAudioClip } from './audioClips';
import { MAX_LANE_POINTS, type LanePoint } from './lanes';
import { uid } from './patch';
import { linesOfTrack } from './trackLines';
import { masterLine } from './mixLines';
import { MASTER_PARAM, MAX_BEAT, MAX_SECTIONS, MAX_TEMPOS, MIN_LENGTH, MIX_PARAMS, sectionsEnd, songEnd, type Clip, type MixLines, type Note, type Song, type SongLoop, type TempoChange, type Track } from './song';
import { harmonyOf, playsDrums } from './songPlayback';
import { beatsBack, secondsBetween, tempoAt } from './songTime';
import { resizeClip } from './timeline';
import type { ParamDef } from './types';

/** A stretch of the song, from a beat up to another (Infinity for all the rest), or that many empty beats. */
export type Stretch = { from: number; to: number } | { empty: number };

/** A stretch of the old song in its place in the new one, where it starts at beat `at`. from: undefined for empty beats. */
interface Piece { at: number; end: number; from?: number; to: number }
/** One that holds a part of the old song. */
type Kept = Piece & { from: number };
const isKept = (p: Piece): p is Kept => p.from !== undefined;

/** Slack for comparing beats, which adding and taking away leaves crumbs on. */
const HAIR = 1e-6;
const tidy = (beat: number) => Math.round(beat * 1e6) / 1e6;
const near = (a: number, b: number) => Math.abs(a - b) < HAIR;
/** How much of a note must be left after a cut for it to start again there, in beats. */
const GOES_ON = 1;

/** The stretches in their new places. Those that follow each other already are joined, so that nothing is cut between them. */
function placed(stretches: readonly Stretch[]): Piece[] {
  const out: Piece[] = [];
  let at = 0;
  for (const x of stretches) {
    const kept = 'from' in x, length = kept ? x.to - x.from : x.empty, last = out[out.length - 1];
    if (!(length > HAIR)) continue;
    const end = tidy(at + length);
    if (kept && last?.from !== undefined && near(last.to, x.from)) { last.to = x.to; last.end = end; }
    else out.push(kept ? { at, end, from: x.from, to: x.to } : { at, end, to: 0 });
    at = end;
  }
  return out;
}

// ---------------------------------------------------------------------------------------------------
// Clips

/** One round of a repeating clip as a clip of its own, that plays the same. */
function roundOf({ loop, ...c }: Clip, k: number): Clip {
  const start = c.start + k * loop!;
  return { ...c, start: tidy(start), length: tidy(Math.min(loop!, c.start + c.length - start)) };
}

/** The clip from a beat inside it on: one clip, or two where a repeating clip is cut within a round that cannot simply be turned. */
function fromBeat(c: Clip, beat: number): Clip[] {
  const by = beat - c.start, { loop } = c;
  if (!loop) return [resizeClip(c, 'start', beat, 0)];
  const k = Math.floor(by / loop + HAIR), within = by - k * loop;
  const later = (n: number): Clip[] => {
    const start = tidy(c.start + n * loop), length = tidy(c.start + c.length - start);
    return length >= MIN_LENGTH ? [{ ...c, start, length }] : [];
  };
  if (within < HAIR) return later(k);
  // Turning the round moves its end, which would cut notes that sound there, in every round to come. A recording cannot be turned at all
  const over = c.notes.some(n => n.start >= 0 && n.start < within - HAIR && n.start + n.length > within + HAIR);
  if (!over && !isAudioClip(c)) return [resizeClip(c, 'start', beat, 0)];
  return [resizeClip(roundOf(c, k), 'start', beat, 0), ...later(k + 1)];
}

/**
 * A clip whose start was cut off, with the notes that sounded across the cut starting again there if enough of them is left. What is
 * left of them before the cut ends at it, so that making the clip longer again brings back the whole note.
 */
function heldOver(c: Clip, s: Song, t: Track): Clip {
  const goesOn = (n: Note) => n.start < -HAIR && n.start + n.length >= GOES_ON && !c.notes.some(x => x.pitch === n.pitch && near(x.start, 0));
  if (!c.notes.some(goesOn)) return c;
  // A following note goes by the chord where it starts, which is now another: so first write the notes down as they are heard
  const harmony = harmonyOf(s, t), heard = settled(c, harmony);
  const notes = heard.notes.flatMap(n => (goesOn(n) ? [{ ...n, length: tidy(-n.start) }, { ...n, start: 0, length: tidy(n.start + n.length) }] : [n]));
  const next = { ...heard, notes };
  return heard.follow && harmony ? { ...next, follow: { ...heard.follow, over: chordsUnder(next, harmony.chords) } } : next;
}

/** What a stretch holds of a clip, still in the clip's old place: nothing, the clip itself, or what is left of it after cutting. */
function within(c: Clip, { from, to }: Kept, s: Song, t: Track, drums: boolean): Clip[] {
  const end = c.start + c.length;
  if (Math.min(end, to) - Math.max(c.start, from) < MIN_LENGTH) return [];
  const short = end > to + HAIR ? resizeClip(c, 'end', to, 0) : c;
  if (c.start >= from - HAIR) return [short];
  return fromBeat(short, from).map(x => (near(x.start, from) && !x.loop && !drums ? heldOver(x, s, t) : x));
}

/** A clip in its new place, the same one if that is where it was. A recording goes on from the same sound, also where the tempo before it is another. */
function moved(c: Clip, by: number, old: Song, now: Song): Clip {
  const start = tidy(c.start + by), next = start === c.start ? c : { ...c, start };
  if (!isAudioClip(next) || next.audio.at >= 0) return next;
  const secs = secondsBetween(old, c.start + next.audio.at, c.start);
  if (Math.abs(secondsBetween(now, start + next.audio.at, start) - secs) < HAIR) return next;
  return { ...next, audio: { ...next.audio, at: tidy(-beatsBack(now, start, secs)) } };
}

/** A track's clips in the new song. now: the new song as far as it is made, with its tempos. */
function rearrangedClips(t: Track, pieces: readonly Kept[], old: Song, now: Song): Clip[] {
  const drums = playsDrums(t.instrument), used = new Set<string>();
  const parts = new Map<Clip, Clip[]>();
  // By piece first, so that the first of several keeps the clip's id; then in the order the clips had
  for (const p of pieces) {
    for (const c of t.clips) {
      for (const x of within(c, p, old, t, drums)) {
        const next = moved(x, p.at - p.from, old, now);
        parts.set(c, [...(parts.get(c) ?? []), used.has(c.id) ? { ...next, id: uid('clip') } : next]);
        used.add(c.id);
      }
    }
  }
  return t.clips.flatMap(c => parts.get(c) ?? []);
}

// ---------------------------------------------------------------------------------------------------
// Chords, tempo changes, lines and the loop

/** Changes that hold until the next, in their new places. at: what holds at a beat of the old song; same: whether two are the same to the ear, as then none is added at a seam. */
function rearrangedChanges<T extends { beat: number }>(changes: readonly T[], pieces: readonly Kept[], at: (beat: number) => T | undefined, same: (a: T | undefined, b: T | undefined) => boolean): T[] {
  const out: T[] = [];
  for (const p of pieces) {
    const there = changes.some(c => near(c.beat, p.from)), first = at(p.from + HAIR);
    if (first && (there || !same(first, out[out.length - 1]))) out.push({ ...first, beat: p.at });
    for (const c of changes) if (c.beat > p.from + HAIR && c.beat < p.to - HAIR) out.push({ ...c, beat: tidy(c.beat - p.from + p.at) });
  }
  return out;
}

/** A line in its new places. At a seam it gets the value it had on either side, and no point where it is level there. Over empty beats it stays where it was. */
export function rearrangedLine(points: Line, pd: ParamDef, pieces: readonly Piece[]): Line {
  const out: { point: LanePoint; added?: boolean }[] = [];
  const add = (beat: number, value: number) => out.push({ point: [beat, value], added: true });
  for (const p of pieces) {
    if (!isKept(p)) {
      const last = out[out.length - 1]?.point[1];
      if (last !== undefined) { add(p.at, last); add(p.end, last); }
      continue;
    }
    const inside = points.filter(([beat]) => beat > p.from + HAIR && beat < p.to - HAIR);
    out.push({ point: [p.at, lineAt(points, pd, p.from + HAIR / 2)], added: !points.some(([beat]) => near(beat, p.from)) });
    for (const [beat, v] of inside) out.push({ point: [tidy(beat - p.from + p.at), v] });
    // The value it comes to, before a jump that may be right at the end; a switch goes on as it is by itself
    if (Number.isFinite(p.to) && !stepped(pd)) add(p.end, points.find(([beat]) => near(beat, p.to))?.[1] ?? lineAt(points, pd, p.to));
  }
  const thin: LanePoint[] = [];
  out.forEach(({ point, added }, i) => {
    const before = thin[thin.length - 1], after = out[i + 1]?.point;
    if (!added || (!before && !after) || (before && before[1] !== point[1]) || (after && after[1] !== point[1])) thin.push(point);
  });
  return thin;
}

/** The loop in the new song: over what is left of what it held, if that still stands together in its order. Of a loop that is copied, the first counts. */
function rearrangedLoop(loop: SongLoop, pieces: readonly Kept[]): SongLoop | undefined {
  const parts = pieces.map(p => ({ p, from: Math.max(loop.start, p.from), to: Math.min(loop.end, p.to) }));
  const left = parts.filter(x => x.to - x.from > HAIR), first = left[0];
  if (!first) return undefined;
  let last = first;
  for (const x of parts.slice(parts.indexOf(first) + 1)) {
    if (x.to - x.from <= HAIR || x.from < last.to - HAIR) break;
    last = x;
  }
  // Whatever is left of it but did not come in that row was torn from it
  if (left.some(x => x.from < first.from - HAIR || x.to > last.to + HAIR)) return undefined;
  const start = tidy(first.from - first.p.from + first.p.at), end = tidy(last.to - last.p.from + last.p.at);
  return end - start >= MIN_LENGTH ? { start, end, ...(loop.off ? { off: true } : {}) } : undefined;
}

/** Lines of the mix, each changed by fn. */
const mapMix = (lines: MixLines, fn: (points: Line, pd: ParamDef) => Line): MixLines =>
  ({ ...(lines.vol ? { vol: fn(lines.vol, MIX_PARAMS.vol) } : {}), ...(lines.pan ? { pan: fn(lines.pan, MIX_PARAMS.pan) } : {}) });

// ---------------------------------------------------------------------------------------------------
// The song

/**
 * The song made of stretches of itself, one after another. A clip is cut only where two stretches meet that did not meet before, and a note
 * held across such a cut starts again after it. What no stretch holds is gone. Key, swing, mix and instruments stay as they are.
 */
export function rearranged(s: Song, stretches: readonly Stretch[]): Song {
  const pieces = placed(stretches), kept = pieces.filter(isKept);
  const { tempos: _tempos, chords: _chords, loop: _loop, ...rest } = s;
  const tempos = rearrangedChanges<TempoChange>(s.tempos ?? [], kept, beat => ({ beat, bpm: tempoAt(s, beat) }), (a, b) => a?.bpm === b?.bpm)
    .filter((x, i, all) => x.bpm !== all[i - 1]?.bpm);
  const chords = rearrangedChanges<ChordChange>(s.chords ?? [], kept, beat => chordAt(s.chords, beat) ?? { beat, root: 0, kind: 'none' },
    (a, b) => (a?.kind ?? 'none') === (b?.kind ?? 'none') && ((a?.kind ?? 'none') === 'none' || (a!.root === b!.root && a!.bass === b!.bass)));
  const loop = s.loop && rearrangedLoop(s.loop, kept), line = (points: Line, pd: ParamDef) => rearrangedLine(points, pd, pieces);
  // The first tempo is the song's own, from its first beat on
  const [first, ...changes] = tempos;
  const now: Song = {
    ...rest, bpm: first?.bpm ?? s.bpm, ...(changes.length ? { tempos: changes } : {}), ...(chords.length ? { chords } : {}), ...(loop ? { loop } : {}),
    ...(s.auto?.vol ? { auto: { vol: line(s.auto.vol, MASTER_PARAM) } } : {}),
  };
  return {
    ...now, tracks: s.tracks.map(t => ({
      ...t, clips: rearrangedClips(t, kept, s, now), instrument: mapLines(t.instrument, line), ...(t.auto ? { auto: mapMix(t.auto, line) } : {}),
    })),
  };
}

/** Why a song made by rearranging cannot be kept, in words for the user; undefined if it can. */
export function overLimit(s: Song): string | undefined {
  if (Math.max(songEnd(s), sectionsEnd(s)) > MAX_BEAT) return 'The song would be too long.';
  if ((s.sections?.length ?? 0) > MAX_SECTIONS) return 'The song would have too many sections.';
  if ((s.chords?.length ?? 0) > MAX_CHORDS) return 'The song would have too many chords.';
  if ((s.tempos?.length ?? 0) > MAX_TEMPOS) return 'The song would have too many tempo changes.';
  const master = masterLine(s), lines = [...(master ? [master] : []), ...s.tracks.flatMap(linesOfTrack)];
  return lines.some(l => l.points.length > MAX_LANE_POINTS) ? 'A line would have too many points.' : undefined;
}

/** The song with empty beats put in at a beat, for all tracks together. */
export const insertBeats = (s: Song, at: number, beats: number): Song => rearranged(s, [{ from: 0, to: at }, { empty: beats }, { from: at, to: Infinity }]);

/** The song without the beats from one up to another, for all tracks together. What comes after moves up. */
export const deleteBeats = (s: Song, from: number, to: number): Song => rearranged(s, [{ from: 0, to: from }, { from: to, to: Infinity }]);

/** The whole bars nearest to the loop, in beats, or undefined without any. */
export function loopBars({ loop, beatsPerBar }: Song): { from: number; to: number } | undefined {
  if (!loop) return undefined;
  const bar = (beat: number) => Math.round(beat / beatsPerBar) * beatsPerBar;
  return bar(loop.end) > bar(loop.start) ? { from: bar(loop.start), to: bar(loop.end) } : undefined;
}
