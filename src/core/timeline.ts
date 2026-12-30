// The rules of the timeline, apart from how it is drawn: its zoom levels and grid, how long it is, and where
// clips end up when they are moved, resized or copied. Places are in beats. ui/tracks/ draws it.
import { everyTake } from './noteTakes';
import type { Brought } from './lineMoves';
import { barAt, barLineFrom, barOf, barsOf, runAt, type Bars } from './bars';
import { shiftFollow } from './chordFollow';
import { LANE_KINDS, LANES, shiftLane, withLane } from './lanes';
import { clamp } from './params';
import { freshLinks, unlinked } from './clipLinks';
import { uid } from './patch';
import { MIN_LENGTH, sectionsEnd, songEnd, type Clip, type Song } from './song';

/** The zoom levels, in pixels per beat. Whole numbers, so grid lines stay sharp. */
export const ZOOMS = [2, 4, 8, 12, 16, 24, 32, 48, 64, 96, 128] as const;
/** The zoom a timeline starts at, and a piano roll. */
export const DEFAULT_ZOOM = 16, DEFAULT_ROLL_ZOOM = 64;

/** The zoom level dir steps further in (1) or out (−1) than `zoom`, or the last one there is. */
export function zoomStep(zoom: number, dir: 1 | -1, zooms: readonly number[] = ZOOMS): number {
  return (dir > 0 ? zooms.find(z => z > zoom) : [...zooms].reverse().find(z => z < zoom)) ?? zoom;
}

/** The zoom level nearest to a zoom between them, for a pinch. */
export const nearestZoom = (zoom: number, zooms: readonly number[] = ZOOMS) => zooms.reduce((a, z) => (Math.abs(Math.log(z / zoom)) < Math.abs(Math.log(a / zoom)) ? z : a));

/** What clips snap to. */
export type Snap = 'bar' | 'beat' | 'half' | 'third' | 'quarter' | 'sixth' | 'eighth' | 'off';
/** The grids to choose from. */
export const SNAPS: { id: Snap; label: string }[] = [
  { id: 'bar', label: 'Bar' }, { id: 'beat', label: 'Beat' }, { id: 'half', label: '1/2 beat' }, { id: 'third', label: '1/3 beat (triplet)' },
  { id: 'quarter', label: '1/4 beat' }, { id: 'sixth', label: '1/6 beat (triplet)' }, { id: 'eighth', label: '1/8 beat' }, { id: 'off', label: 'Off' },
];

/** How near the edge of a view something may lie before it scrolls there, in pixels. */
const SIGHT_MARGIN = 40;
/** Where to scroll a view, of a size and scrolled to `from`, so that a stretch of its page is in sight: as little as will do, or with it in the middle when it is far off. Undefined if it is in sight. */
export function intoSight(start: number, end: number, from: number, size: number): number | undefined {
  const margin = Math.max(0, Math.min(SIGHT_MARGIN, (size - (end - start)) / 2)), low = end + margin - size, high = start - margin;
  if (size <= 0 || (from >= low && from <= high) || (start >= from && end <= from + size)) return undefined;
  const to = from > high ? high : low;
  return Math.max(0, Math.abs(to - from) > size ? (start + end - size) / 2 : to);
}

/** The part of a beat that fits evenly into a bar: a whole one, or less in bars such as 7/8, whose lines would drift apart from the beats. */
export const beatLine = (beatsPerBar: number) => [1, 0.5].find(b => beatsPerBar % b === 0) ?? 0.25;

/** What places snap to: lines this many beats apart, none at all (0), or, in a song whose bar length changes, lines that start afresh at each change. */
export type Grid = number | { snap: Snap; bars: Bars };

/** How far apart the lines of a grid are where bars have a length. */
export function gridStep(snap: Snap, beatsPerBar: number): number {
  const beat = beatLine(beatsPerBar);
  return { bar: beatsPerBar, beat, half: Math.min(beat, 0.5), third: 1 / 3, quarter: 0.25, sixth: 1 / 6, eighth: 0.125, off: 0 }[snap];
}

/** The grid of a choice in a song. */
export const gridOf = (snap: Snap, bars: Bars): Grid => (bars.meters && snap !== 'off' ? { snap, bars: barsOf(bars) } : gridStep(snap, bars.beatsPerBar));

/** The step of the grid a beat is in, from one line to the next; nothing but the beat itself without a grid. */
function cellAt(beat: number, grid: Grid): { from: number; to: number } {
  if (typeof grid === 'object') {
    const run = runAt(grid.bars, beat), step = gridStep(grid.snap, run.length), from = run.from + Math.floor((beat - run.from) / step + 1e-6) * step;
    return { from, to: Math.min(from + step, run.to) };
  }
  const from = grid > 0 ? Math.floor(beat / grid + 1e-6) * grid : beat;
  return { from, to: from + grid };
}

/** The line of the grid nearest to a beat, or the beat itself without a grid. Never before the start of the song. */
export function snapTo(beat: number, grid: Grid): number {
  if (typeof grid !== 'object') return Math.max(0, grid > 0 ? Math.round(beat / grid) * grid : beat);
  const { from, to } = cellAt(Math.max(0, beat), grid);
  return beat - from < to - beat ? from : to;
}
/** The start of the grid step a beat is in, or the beat itself without a grid. */
export const snapDown = (beat: number, grid: Grid) => Math.max(0, cellAt(beat, grid).from);
/** The end of the grid step a beat is in, or the beat itself without a grid. */
export const stepEnd = (beat: number, grid: Grid) => cellAt(beat, grid).to;
/** How long the grid step is that a beat is in; 0 without a grid. */
export function stepAt(beat: number, grid: Grid): number {
  if (typeof grid !== 'object') return grid;
  const { from, to } = cellAt(Math.max(0, beat), grid);
  return to - from;
}

/** The beat of a clip that is heard at a beat of the song: in a repeating clip, that of the round it falls in. Before and after the clip it goes on counting. */
export function beatInClip(c: Clip, beat: number): number {
  const at = beat - c.start;
  return c.loop && at >= 0 && at < c.length ? at % c.loop : at;
}

/** The stretch drawn by a drag from one beat to another: between the lines of the grid nearest to both, which is where the cursor shows them, and at least a step long. */
export function drawnSpan(from: number, to: number, grid: Grid): { start: number; length: number } {
  const a = snapTo(from, grid), b = snapTo(to, grid);
  if (a !== b) return { start: Math.min(a, b), length: Math.abs(b - a) };
  const step = to < from && a > 0 ? stepAt(a - 1e-3, grid) || MIN_LENGTH : 0;
  return step ? { start: Math.max(0, a - step), length: Math.min(a, step) } : { start: a, length: stepAt(a, grid) || MIN_LENGTH };
}

/** Free bars shown after the end of the song, and the fewest bars shown at all. */
const ROOM_AFTER = 8, MIN_BARS = 32;

/** How many beats the timeline shows: the song with room to go on after it, and at least `fill`, which fills the view. reached: a beat to have room after as well. */
export function timelineBeats(s: Song, fill = 0, reached = 0): number {
  const last = barAt(s, barLineFrom(s, Math.max(reached, songEnd(s), s.loop?.end ?? 0, s.chords?.[s.chords.length - 1].beat ?? 0, sectionsEnd(s), s.meters?.[s.meters.length - 1].beat ?? 0, s.keys?.[s.keys.length - 1].beat ?? 0))).index;
  return Math.max(barOf(s, Math.max(last + ROOM_AFTER, MIN_BARS)).start, Math.ceil(fill));
}

/** Every how many bars the ruler shows a number, so that the numbers are at least `room` pixels apart. */
export function barStep(barWidth: number, room = 36): number {
  let step = 1;
  while (step * barWidth < room) step *= 2;
  return step;
}

/** How near the middles of two rows must be for one to lie on the other, as a part of the height of the one below. */
const ON_TOP = 0.25;

/**
 * Where in a list a dragged row lands, whose middle is at y: on one of the others that `takes` it, while it all but covers that, or else at a place
 * counted among the others, before the first whose middle is below it. rows: as they show now, with the dragged one's empty place, `held`. A row
 * it has passed makes way by that place, so it takes a turn back to pass it again, and nothing flickers.
 */
export function landingPlace(rows: readonly { top: number; bottom: number }[], held: number, y: number, takes: (row: number) => boolean = () => false): { to: number; onto?: number } {
  const middle = (r: { top: number; bottom: number }) => (r.top + r.bottom) / 2;
  const onto = rows.findIndex((r, i) => i !== held && Math.abs(middle(r) - y) < (r.bottom - r.top) * ON_TOP && takes(i));
  // The row it lies on stays where it is
  const to = rows.filter((r, i) => i !== held && (i === onto ? i < held : middle(r) < y)).length;
  return onto < 0 ? { to } : { to, onto };
}

/** A clip and the track it is on. brings: for a copy, the lines that come along with it (see core/lineMoves.ts). */
export interface PlacedClip { trackId: string; clip: Clip; brings?: Brought }

/** The song's clips with these ids, and their tracks, from the top track down. */
export const placedClips = (s: Song, ids: readonly string[]): PlacedClip[] =>
  s.tracks.flatMap(t => t.clips.filter(c => ids.includes(c.id)).map(clip => ({ trackId: t.id, clip })));

/**
 * The ids of two clips and of all between them: those that start no earlier than the first and no later than the last, on
 * their track or, if they are on two, on these and every track between. Just `to` if there is no clip `from`.
 */
export function clipsBetween(s: Song, from: string | undefined, to: string): string[] {
  const row = (id?: string) => s.tracks.findIndex(t => t.clips.some(c => c.id === id)), a = row(from), b = row(to);
  if (a < 0 || b < 0) return [to];
  const starts = placedClips(s, [from!, to]).map(p => p.clip.start), first = Math.min(...starts), last = Math.max(...starts);
  return s.tracks.slice(Math.min(a, b), Math.max(a, b) + 1).flatMap(t => t.clips.filter(c => c.start >= first && c.start <= last).map(c => c.id));
}

/**
 * Clips moved together, by a number of beats and of tracks down the list (trackIds, in order). They keep their places
 * relative to each other: the move stops where one of them meets the start of the song or the first or last track.
 */
export function shiftClips(placed: readonly PlacedClip[], beats: number, rows: number, trackIds: readonly string[]): PlacedClip[] {
  if (!placed.length) return [];
  const at = placed.map(p => trackIds.indexOf(p.trackId));
  const by = Math.max(beats, -Math.min(...placed.map(p => p.clip.start)));
  const down = clamp(rows, -Math.min(...at), trackIds.length - 1 - Math.max(...at));
  return placed.map((p, i) => ({ ...p, trackId: trackIds[at[i] + down], clip: { ...p.clip, start: p.clip.start + by } }));
}

/** Copies of clips, in the same places, with ids of their own. They are linked to each other as the clips were, but not to those. */
export function copyClips(placed: readonly PlacedClip[]): PlacedClip[] {
  const fresh = freshLinks();
  return placed.map(p => ({ ...p, clip: { ...fresh(p.clip), id: uid('clip') } }));
}

/** The stretch of the song clips take up together, or undefined for none. */
export const spanOf = (placed: readonly PlacedClip[]): { start: number; end: number } | undefined =>
  (placed.length ? {
    start: Math.min(...placed.map(p => p.clip.start)),
    end: Math.max(...placed.map(p => p.clip.start + p.clip.length)),
  } : undefined);

/** Copies of clips placed right after them, as a group, so that duplicating again and again repeats it. */
export function duplicateClips(placed: readonly PlacedClip[]): PlacedClip[] {
  const span = spanOf(placed);
  return span ? copyClips(placed).map(p => ({ ...p, clip: { ...p.clip, start: p.clip.start + span.end - span.start } })) : [];
}

/** Rounds away the crumbs that moving note starts back and forth leaves. */
const tidy = (beat: number) => Math.round(beat * 1e6) / 1e6;

/**
 * A clip with its start or end moved to a beat, at least `min` beats from its other end. Its notes and lanes stay where they are in
 * the song, and those it no longer covers are kept: withoutNotesPast (core/clipShorten.ts) takes them out where the user moves the end. In a repeating clip, the
 * repeats stay where they are too. A linked clip whose start moves is linked no more, as its notes now start elsewhere in it.
 */
export function resizeClip(c: Clip, edge: 'start' | 'end', beat: number, min = MIN_LENGTH): Clip {
  if (edge === 'end') return { ...c, length: Math.max(min, beat - c.start) };
  if (c.takes) return everyTake(c, x => resizeClip(x, edge, beat, min));
  const end = c.start + c.length, start = clamp(beat, 0, Math.max(0, end - min)), by = start - c.start, { loop } = c;
  if (!by) return c;
  const notes = c.notes.map(n => {
    if (!loop) return { ...n, start: tidy(n.start - by) };
    if (n.start < 0 || n.start >= loop) return n; // never played, so it must not come round now
    const at = tidy((((n.start - by) % loop) + loop) % loop);
    return { ...n, start: at >= loop ? 0 : at };
  });
  // A recording stays where it is in the song, so it starts that much earlier in the clip
  const moved: Clip = { ...unlinked(c), start, length: end - start, notes, ...(c.audio ? { audio: { ...c.audio, at: tidy(c.audio.at - by) } } : {}), ...(c.follow ? { follow: shiftFollow(c.follow, by, loop) } : {}) };
  return LANE_KINDS.reduce((clip, k) => (c.lanes?.[k] ? withLane(clip, k, shiftLane(c.lanes[k], by, loop, LANES[k].rest)) : clip), moved);
}

/** Where a stretch of beats begins and ends in a song this long, as shares of it from 0 to 1. */
export const shareOf = ({ from, to }: { from: number; to: number }, length: number): [number, number] => {
  const share = (beat: number) => (length > 0 ? Math.min(1, Math.max(0, beat / length)) : 0);
  return [share(from), share(to)];
};

/** The clips that a choice for the recording of one of them is for: those selected with it that play the same one, or only it. */
export const sameRecording = (s: Song, c: Clip, selected: readonly string[]) =>
  (selected.includes(c.id) ? placedClips(s, selected).filter(p => p.clip.audio && p.clip.audio.sample === c.audio?.sample) : placedClips(s, [c.id]));
