// The rules for recording notes into a song: where a played note lands, and in which clip; and the moves of a keyboard's wheels into its lanes.
import { isAudioClip } from './audioClips';
import { followNotes, settled } from './chordFollow';
import { barAt, barLineFrom } from './bars';
import { chordAt } from './chords';
import { harmonyOf } from './songPlayback';
import { withLane, type LaneKind, type LanePoint } from './lanes';
import { putClip, type Clip, type Note, type Song, type SongLoop, type Track } from './song';
import { keyAt } from './scales';
import { snapTo, type Grid, type Snap } from './timeline';

/** Slack for a note that ends a hair into a bar: it does not need that bar. In bars. */
const SLACK = 1e-3;
const tidy = (beat: number) => Math.round(beat * 1e6) / 1e6;

/**
 * What recorded notes snap to. quantize: the setting for recording; cells: what the drum editor snaps to, while it is open. A hit played there goes
 * into a cell, as one that is clicked does; with its Snap off, the setting counts as anywhere else.
 */
export const recordedSnap = (quantize: Snap, cells?: Snap): Snap => (cells && cells !== 'off' ? cells : quantize);

/**
 * The nearest line of a grid to a beat played, or the beat itself without a grid. In a loop, a note played just
 * ahead of the loop's end was meant for its start, and goes there.
 */
export function quantizeBeat(beat: number, grid: Grid, loop?: SongLoop): number {
  if (!grid) return beat;
  const at = snapTo(beat, grid);
  return loop && beat < loop.end && at >= loop.end ? loop.start : at;
}

/** Where something recorded at a beat goes: the clip, maybe new or made longer, and the beat of the clip. */
interface Place { clip: Clip; at: number }

/**
 * Where something recorded from `start` for `length` beats goes on a track. It goes into the clip that is there already, in the round
 * playing then if that clip repeats. Where there is none, the last clip made by this take is made longer, or a new one is added, in whole
 * bars as far as other clips leave room. Recordings are left alone: nothing is recorded into them.
 */
function placeOf(s: Song, track: Track, start: number, length: number, own: readonly string[], newId: string, into?: string): Place {
  const clips = track.clips.filter(c => !isAudioClip(c));
  const bar = barAt(s, start), barEnd = Math.max(bar.end, barLineFrom(s, start + length - SLACK * bar.length));
  const end = Math.min(barEnd, ...track.clips.filter(c => c.start > start).map(c => c.start));

  // The clip asked for, or else the one drawn on top, if several lie here
  const here = clips.filter(c => c.start <= start && start < c.start + c.length);
  const under = here.find(c => c.id === into) ?? here[here.length - 1];
  const before = clips.filter(c => c.start + c.length <= start).sort((a, b) => b.start + b.length - a.start - a.length)[0];
  const clip = under ?? (before && own.includes(before.id) ? before : undefined);
  if (clip && (under || !clip.loop)) {
    const at = start - clip.start;
    const longer = own.includes(clip.id) && !clip.loop ? Math.max(clip.length, end - clip.start) : clip.length;
    return { clip: { ...clip, length: longer }, at: tidy(clip.loop ? at % clip.loop : at) };
  }
  const from = Math.max(bar.start, before ? before.start + before.length : 0);
  return { clip: { id: newId, kind: 'notes', start: from, length: end - from, notes: [] }, at: tidy(start - from) };
}

/**
 * The song with a recorded note on a track; its start is in beats from the start of the song. See placeOf for the clip it goes into.
 * own: the ids of the clips this take has added; newId: the id for another; into: the clip to record in, if it is there.
 */
export function recordNote(s: Song, trackId: string, note: Note, own: readonly string[], newId: string, into?: string): Song {
  const track = s.tracks.find(t => t.id === trackId);
  if (!track) return s;
  const { clip, at } = placeOf(s, track, note.start, note.length, own, newId, into);
  if (!clip.follow) return putClip(s, trackId, { ...clip, notes: [...clip.notes, { ...note, start: at }] });
  // The clip keeps its notes as heard in its first round. A note played in a later one, over another chord, is written as it would be there
  const h = harmonyOf(s, track), settledClip = settled(clip, h);
  const [pitch] = h ? followNotes([note.pitch], chordAt(h.chords, note.start), chordAt(settledClip.follow!.over, at), clip.follow.way, settledClip.follow!.key, keyAt(h, note.start)) : [note.pitch];
  return putClip(s, trackId, { ...settledClip, notes: [...settledClip.notes, { ...note, pitch, start: at }] });
}

/**
 * The song with recorded moves of a wheel in a lane of a track's clips. points: in beats of the song, in order; what the lane held
 * after `from` up to the last of them is written over, as the wheel was held there. Each point goes where a note played then would,
 * so a bend before the first note of a take makes the clip the note goes into. own, newId, into: as for recordNote.
 */
export function recordLane(s: Song, trackId: string, kind: LaneKind, from: number, points: readonly LanePoint[], own: readonly string[], newId: string, into?: string): Song {
  let out = s;
  // The points of each clip, in its own beats
  const byClip = new Map<string, LanePoint[]>();
  for (const [beat, value] of points) {
    const track = out.tracks.find(t => t.id === trackId);
    if (!track) return s;
    const { clip, at } = placeOf(out, track, beat, 0, own, newId, into);
    if (!track.clips.some(c => c.id === clip.id && c.length === clip.length)) out = putClip(out, trackId, clip);
    byClip.set(clip.id, [...(byClip.get(clip.id) ?? []), [at, value]]);
  }
  for (const [id, mine] of byClip) {
    const clip = out.tracks.find(t => t.id === trackId)?.clips.find(c => c.id === id);
    if (!clip) continue;
    // Written over from `from`, unless that lies in another clip or an earlier round of this one
    const start = from - clip.start, after = clip.loop || start < 0 || start > mine[0][0] ? mine[0][0] - 1e-6 : start;
    const last = mine[mine.length - 1][0];
    const kept = (clip.lanes?.[kind] ?? []).filter(([b]) => b <= after || b > last);
    out = putClip(out, trackId, withLane(clip, kind, [...kept, ...mine].sort((a, b) => a[0] - b[0])));
  }
  return out;
}
