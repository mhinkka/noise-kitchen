// Rearranging a song: cutting it into stretches and laying them end to end again, in another order, twice, or not at all. Moving,
// copying and deleting a part of the song, and putting empty bars in, are all this one deed. Clips, chords, tempo changes and lines
// go along with the beats they are on. Pure rules, which know nothing of sections. See decision 63.
import { barAt, nearestBar, tidyMeters } from './bars';
import { mapLines, lineAt, stepped, type Line } from './automation';
import { chordAt, MAX_CHORDS, type ChordChange } from './chords';
import { isAudioClip } from './audioClips';
import { clipWithin } from './clipCut';
import { MAX_LANE_POINTS, type LanePoint } from './lanes';
import { freshLinks, keepLinks } from './clipLinks';
import { isSung, MAX_LYRIC_LINES, type LyricLine } from './lyrics';
import { otherLyrics } from './lyricSets';
import { uid } from './patch';
import { keyAt, MAX_KEYS, plainKey, tidyKeys, type KeyChange } from './scales';
import { linesOfTrack } from './trackLines';
import { masterLine } from './mixLines';
import { MASTER_PARAM, MAX_BEAT, MAX_METERS, MAX_SECTIONS, MAX_TEMPOS, MIN_LENGTH, MIX_PARAMS, sectionsEnd, songEnd, type Clip, type MeterChange, type MixLines, type Song, type SongLoop, type TempoChange, type Track } from './song';
import { playsDrums } from './songPlayback';
import { beatsBack, secondsBetween, tempoAt } from './songTime';
import type { ParamDef } from './types';

/** A stretch of the song, from a beat up to another (Infinity for all the rest), or that many empty beats. */
export type Stretch = { from: number; to: number } | { empty: number };

/** A stretch of the old song in its place in the new one, where it starts at beat `at`. from: undefined for empty beats; line: the line it is of, where not the one at hand. */
export interface Piece { at: number; end: number; from?: number; to: number; line?: Line }
/** One that holds a part of the old song. */
type Kept = Piece & { from: number };
const isKept = (p: Piece): p is Kept => p.from !== undefined;

/** Slack for comparing beats, which adding and taking away leaves crumbs on. */
const HAIR = 1e-6;
const tidy = (beat: number) => Math.round(beat * 1e6) / 1e6;
const near = (a: number, b: number) => Math.abs(a - b) < HAIR;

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

/** A clip in its new place, the same one if that is where it was. A recording goes on from the same sound, also where the tempo before it is another. */
function moved(c: Clip, by: number, old: Song, now: Song): Clip {
  const start = tidy(c.start + by), next = start === c.start ? c : { ...c, start };
  if (!isAudioClip(next) || next.audio.at >= 0) return next;
  if (next.audio.bpm) return next; // as many beats in are the same sound anywhere
  const secs = secondsBetween(old, c.start + next.audio.at, c.start);
  if (Math.abs(secondsBetween(now, start + next.audio.at, start) - secs) < HAIR) return next;
  return { ...next, audio: { ...next.audio, at: tidy(-beatsBack(now, start, secs)) } };
}

/** A track's clips in the new song. now: the new song as far as it is made, with its tempos; copied: links the copies of a piece to each other only. */
function rearrangedClips(t: Track, pieces: readonly Kept[], old: Song, now: Song, copied: (piece: Kept) => (c: Clip) => Clip): Clip[] {
  const drums = playsDrums(t.instrument), used = new Set<string>();
  const parts = new Map<Clip, Clip[]>();
  // By piece first, so that the first of several keeps the clip's id; then in the order the clips had
  for (const p of pieces) {
    for (const c of t.clips) {
      for (const x of clipWithin(c, p, old, t, drums)) {
        const next = moved(x, p.at - p.from, old, now);
        parts.set(c, [...(parts.get(c) ?? []), used.has(c.id) ? { ...copied(p)(next), id: uid('clip') } : next]);
        used.add(c.id);
      }
    }
  }
  return t.clips.flatMap(c => parts.get(c) ?? []);
}

// ---------------------------------------------------------------------------------------------------
// Chords, lyrics, tempo changes, lines and the loop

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

/**
 * The lyrics in their new places. Lines without a place go with the one placed before them: the space between verses each time, but words only
 * once, and never away with bars that are deleted, as nobody has said yet where they are sung.
 */
export function rearrangedLyrics(lines: readonly LyricLine[], pieces: readonly Kept[]): LyricLine[] {
  const out: { line: LyricLine; from: number }[] = [], told = new Set<number>();
  /** The lines without a place after a line, or from the first one on. */
  const after = (from: number) => { let to = from; while (to < lines.length && lines[to].beat === undefined) to++; return lines.slice(from, to).map((line, i) => ({ line, from: from + i })); };
  const add = (all: readonly { line: LyricLine; from: number }[]) => {
    for (const x of all) if (!isSung(x.line) || !told.has(x.from)) { out.push(x); told.add(x.from); }
  };
  add(after(0));
  for (const p of pieces) lines.forEach((line, from) => {
    const { beat } = line;
    if (beat === undefined || beat < p.from - HAIR || beat >= p.to - HAIR) return;
    out.push({ line: { ...line, beat: tidy(Math.max(beat - p.from, 0) + p.at) }, from });
    add(after(from + 1));
  });
  // Words whose line went away stay where they were in the text
  lines.forEach((line, from) => {
    if (line.beat !== undefined || !isSung(line) || told.has(from)) return;
    let at = out.length;
    while (at > 0 && out[at - 1].from > from) at--;
    out.splice(at, 0, { line, from });
  });
  return out.map(x => x.line);
}

/** Changes of the bar length in their new places. A stretch that did not come after the one before it starts a bar of its own, as that one may end in a bar cut short; tidyMeters drops those that make no difference. */
function rearrangedMeters(s: Song, pieces: readonly Kept[]): MeterChange[] {
  const { meters } = s;
  if (!meters) return [];
  return pieces.flatMap((p, i) => {
    const before = pieces[i - 1], goesOn = before && near(before.to, p.from) && near(before.at + before.to - before.from, p.at) && !meters.some(m => near(m.beat, p.from));
    return [...(goesOn ? [] : [{ beat: p.at, beatsPerBar: barAt(s, p.from).length }]),
      ...meters.filter(m => m.beat > p.from + HAIR && m.beat < p.to - HAIR).map(m => ({ ...m, beat: tidy(m.beat - p.from + p.at) }))];
  });
}

/** A line in its new places. At a seam it gets the value it had on either side, and no point where it is level there. Over empty beats it stays where it was. */
export function rearrangedLine(all: Line, pd: ParamDef, pieces: readonly Piece[]): Line {
  const out: { point: LanePoint; added?: boolean }[] = [];
  const add = (beat: number, value: number) => out.push({ point: [beat, value], added: true });
  for (const p of pieces) {
    if (!isKept(p)) {
      const last = out[out.length - 1]?.point[1];
      if (last !== undefined) { add(p.at, last); add(p.end, last); }
      continue;
    }
    const points = p.line ?? all, inside = points.filter(([beat]) => beat > p.from + HAIR && beat < p.to - HAIR);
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
 * held across such a cut starts again after it. What no stretch holds is gone. Swing, mix and instruments stay as they are.
 */
export function rearranged(s: Song, stretches: readonly Stretch[]): Song {
  const pieces = placed(stretches), kept = pieces.filter(isKept);
  const { tempos: _tempos, meters: _meters, chords: _chords, lyrics, key: _key, keys: _keys, loop: _loop, ...rest } = s;
  const tempos = rearrangedChanges<TempoChange>(s.tempos ?? [], kept, beat => ({ beat, bpm: tempoAt(s, beat) }), (a, b) => a?.bpm === b?.bpm)
    .filter((x, i, all) => x.bpm !== all[i - 1]?.bpm);
  const chords = rearrangedChanges<ChordChange>(s.chords ?? [], kept, beat => chordAt(s.chords, beat) ?? { beat, root: 0, kind: 'none' },
    (a, b) => (a?.kind ?? 'none') === (b?.kind ?? 'none') && ((a?.kind ?? 'none') === 'none' || (a!.root === b!.root && a!.bass === b!.bass)));
  const keys = rearrangedChanges<KeyChange>(s.keys ?? [], kept, beat => { const k = keyAt(s, beat); return k && { ...k, beat }; }, (a, b) => a?.root === b?.root && a?.scale === b?.scale);
  const key = keys.find(k => k.beat === 0) ?? keyAt(s, kept[0]?.from ?? 0), laterKeys = tidyKeys(key, keys.filter(k => k.beat > 0));
  const meters = rearrangedMeters(s, kept);
  const loop = s.loop && rearrangedLoop(s.loop, kept), line = (points: Line, pd: ParamDef) => rearrangedLine(points, pd, pieces);
  // The first tempo is the song's own, from its first beat on
  const [first, ...changes] = tempos;
  // So is the first bar length
  const own = meters.find(m => m.beat === 0)?.beatsPerBar ?? s.beatsPerBar, bars = tidyMeters(own, meters);
  const now: Song = {
    ...rest, beatsPerBar: own, ...(bars.length ? { meters: bars } : {}), bpm: first?.bpm ?? s.bpm, ...(changes.length ? { tempos: changes } : {}), ...(key ? { key: plainKey(key) } : {}), ...(laterKeys.length ? { keys: laterKeys } : {}),
    ...(chords.length ? { chords } : {}), ...(loop ? { loop } : {}),
    ...(s.auto?.vol ? { auto: { vol: line(s.auto.vol, MASTER_PARAM) } } : {}),
  };
  const words = rearrangedLyrics(lyrics ?? [], kept), others = otherLyrics(s, lines => rearrangedLyrics(lines, kept));
  const fresh = new Map(kept.map(p => [p, freshLinks()] as const)), copied = (p: Kept) => fresh.get(p)!;
  return keepLinks(s, {
    ...now, ...(words.some(isSung) ? { lyrics: words } : {}), ...(others ? { lyricSets: others } : {}), tracks: s.tracks.map(t => ({
      ...t, clips: rearrangedClips(t, kept, s, now, copied), instrument: mapLines(t.instrument, line), ...(t.auto ? { auto: mapMix(t.auto, line) } : {}),
    })),
  });
}

/** Why a song made by rearranging cannot be kept, in words for the user; undefined if it can. */
export function overLimit(s: Song): string | undefined {
  if (Math.max(songEnd(s), sectionsEnd(s)) > MAX_BEAT) return 'The song would be too long.';
  if ((s.sections?.length ?? 0) > MAX_SECTIONS) return 'The song would have too many sections.';
  if ((s.chords?.length ?? 0) > MAX_CHORDS) return 'The song would have too many chords.';
  if ([s.lyrics, ...(s.lyricSets ?? []).map(x => x.lines)].some(lines => (lines?.length ?? 0) > MAX_LYRIC_LINES)) return 'The lyrics would have too many lines.';
  if ((s.tempos?.length ?? 0) > MAX_TEMPOS) return 'The song would have too many tempo changes.';
  if ((s.meters?.length ?? 0) > MAX_METERS) return 'The song would have too many changes of the bar length.';
  if ((s.keys?.length ?? 0) > MAX_KEYS) return 'The song would have too many changes of key.';
  const master = masterLine(s), lines = [...(master ? [master] : []), ...s.tracks.flatMap(linesOfTrack)];
  return lines.some(l => l.points.length > MAX_LANE_POINTS) ? 'A line would have too many points.' : undefined;
}

/** How many beats so many empty bars are that are put in at a bar line: as long as the bars before it. */
export const emptyBars = (s: Song, at: number, bars: number): number => bars * barAt(s, Math.max(0, at - 1e-3)).length;

/** The song with empty beats put in at a beat, for all tracks together. */
export const insertBeats = (s: Song, at: number, beats: number): Song => rearranged(s, [{ from: 0, to: at }, { empty: beats }, { from: at, to: Infinity }]);

/** The song without the beats from one up to another, for all tracks together. What comes after moves up. */
export const deleteBeats = (s: Song, from: number, to: number): Song => rearranged(s, [{ from: 0, to: from }, { from: to, to: Infinity }]);

/** The whole bars nearest to the loop, in beats, or undefined without any. */
export function loopBars(s: Song): { from: number; to: number } | undefined {
  const { loop } = s;
  if (!loop) return undefined;
  const bar = (beat: number) => nearestBar(s, beat);
  return bar(loop.end) > bar(loop.start) ? { from: bar(loop.start), to: bar(loop.end) } : undefined;
}
