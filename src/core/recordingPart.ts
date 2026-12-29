// A part of the recordings of one track, chosen by dragging over their waves in the recording editor, and cutting, copying and pasting it as in
// an editor of samples. The samples themselves are never changed: a part is cut out by splitting the pieces at its edges, and what is copied is pieces,
// which go on any track. Pure rules; ui/recording/usePart.ts has the keys and the menu. See decision 222.
import { clipWithin, splitClips, splitsAt } from './clipCut';
import { broughtBy, linesCarried } from './lineMoves';
import type { BeatRange } from './passage';
import { recordingsOn } from './recordingPieces';
import { putClip, removeClips, type Clip, type Song } from './song';
import { choiceCount, choiceNow, withoutChoice } from './takeChoices';
import { droppingTakes, stackTakes } from './takePicking';
import { snapTo, spanOf, type Grid } from './timeline';
import { copyOfClips, placeCopies, type Copied } from './trackCopy';

/** Slack for pieces that touch, in beats: also for a sliver that is too short to be split off. */
const TOUCH = 1 / 64;
const endOf = (c: Clip) => c.start + c.length;
const tidy = (beat: number) => Math.round(beat * 1e6) / 1e6;
const recordings = (s: Song, trackId: string) => recordingsOn(s.tracks.find(t => t.id === trackId));

/** A part with one of its borders moved to a beat, or to the line of the grid nearest to it. Past the other border, the two change places; right on it nothing changes, as a part has a length. */
export function withBorder(range: BeatRange, border: keyof BeatRange, beat: number, grid: Grid): BeatRange {
  const to = Math.max(0, snapTo(beat, grid)), other = border === 'from' ? range.to : range.from;
  return Math.abs(to - other) < TOUCH ? range : { from: Math.min(to, other), to: Math.max(to, other) };
}

/** What is copied of clips, as the clipboard holds it. */
export type CopiedClips = Extract<Copied, { kind: 'clips' }>;

/** The song with the recordings of a track split at some beats, where they can be. */
const splitAt = (s: Song, trackId: string, beats: readonly number[]): Song =>
  beats.reduce((x, beat) => splitClips(x, recordings(x, trackId).filter(c => splitsAt(c, beat)).map(c => c.id), beat).song, s);

/** The recordings that lie in a part, once they are split at its edges. */
const inPart = (s: Song, trackId: string, { from, to }: BeatRange) =>
  recordings(s, trackId).filter(c => { const middle = c.start + c.length / 2; return middle > from && middle < to; });

/** Whether any recording of a track sounds in a part, so that there is something to copy. */
export function holdsSound(s: Song, trackId: string, range: BeatRange): boolean {
  const track = s.tracks.find(t => t.id === trackId);
  return !!track && recordingsOn(track).some(c => clipWithin(c, range, s, track).length > 0);
}

/** Whether recordings in a part have others under them, so that taking out what plays leaves those. */
export function holdsTakes(s: Song, trackId: string, { from, to }: BeatRange): boolean {
  return recordings(s, trackId).some(c => choiceCount(c.audio) > 1 && c.start < to - TOUCH && endOf(c) > from + TOUCH);
}

/** What a part holds, as pieces for the clipboard with the lines of knobs under them, or null for nothing. */
export function copyPart(s: Song, trackId: string, range: BeatRange): CopiedClips | null {
  const cut = splitAt(s, trackId, [range.from, range.to]), copied = copyOfClips(cut, inPart(cut, trackId, range).map(c => c.id));
  return copied?.kind === 'clips' ? copied : null;
}

/** The song with some recordings later or earlier, by their ids, and with the lines under them if they are to go along. */
function shifted(s: Song, trackId: string, by: ReadonlyMap<string, number>, lines: boolean): Song {
  const next = recordings(s, trackId).filter(c => by.get(c.id)).reduce((x, c) => putClip(x, trackId, { ...c, start: tidy(c.start + by.get(c.id)!) }), s);
  return lines ? linesCarried(s, next) : next;
}

/**
 * The song without what a part holds. close: where the sound went on at both edges, the two ends come together: what follows without a gap moves
 * earlier, and what comes after a gap stays in its place in the song. Where there are other takes only the one that plays goes, and nothing moves, or the
 * takes would no longer lie at the same place (decision 224). lines: the lines of knobs go along with what moves.
 */
export function withoutPart(s: Song, trackId: string, range: BeatRange, { close, lines }: { close: boolean; lines: boolean }): Song {
  const { from, to } = range, cut = splitAt(s, trackId, [from, to]), gone = inPart(cut, trackId, range).map(c => c.id);
  if (!gone.length) return s;
  if (close && holdsTakes(s, trackId, range)) return droppingTakes(cut, gone, c => withoutChoice(c, choiceNow(c.audio!)));
  const left = removeClips(cut, gone), rest = recordings(left, trackId);
  if (!close || !rest.some(c => c.start < from && endOf(c) >= from - TOUCH)) return left;
  const by = new Map<string, number>();
  let end = to;
  for (const c of rest.filter(c => c.start >= to - TOUCH)) {
    if (c.start > end + TOUCH) break;
    by.set(c.id, from - to);
    end = Math.max(end, endOf(c));
  }
  return shifted(left, trackId, by, lines);
}

/**
 * The song with copied pieces put into the recordings of a track at a beat, and their ids. A recording there is split, and goes on after them. What comes
 * later moves only as far as it must to make room, so that a gap takes up what it can.
 */
export function withInserted(s: Song, trackId: string, beat: number, { rows, lines: under }: CopiedClips, lines: boolean): { song: Song; ids: string[] } {
  const placed = placeCopies(s, rows, trackId, beat, under), span = spanOf(placed);
  if (!span) return { song: s, ids: [] };
  const cut = splitAt(s, trackId, [beat]), by = new Map<string, number>();
  let free = span.end, end = -Infinity, step = 0;
  for (const c of recordings(cut, trackId).filter(c => c.start >= beat - TOUCH)) {
    // Pieces that touch or overlap move as one
    if (c.start > end + TOUCH) { step = Math.max(0, free - c.start); if (!step) break; }
    by.set(c.id, step);
    end = Math.max(end, endOf(c));
    free = Math.max(free, end + step);
  }
  const room = shifted(cut, trackId, by, lines), next = placed.reduce((x, p) => putClip(x, p.trackId, p.clip), room);
  return { song: lines ? linesCarried(room, next, broughtBy(placed)) : next, ids: placed.map(p => p.clip.id) };
}

/** The song with copied pieces laid over the takes of a track at a beat, as another take that plays, and their ids. Nothing moves. */
export function withLaidOver(s: Song, trackId: string, beat: number, { rows }: CopiedClips): { song: Song; ids: string[] } {
  const placed = placeCopies(s, rows, trackId, beat), ids = placed.map(p => p.clip.id);
  return { song: stackTakes(placed.reduce((x, p) => putClip(x, trackId, p.clip), s), ids), ids };
}

/** Whether what was copied can go into the recordings of one track: recordings of one track, and nothing else. */
export const isPartLike = ({ rows }: CopiedClips) => rows.length === 1 && rows[0].every(c => !!c.audio);
