// The rules for recording notes into a song: where a played note lands, and in which clip.
import { putClip, type Note, type Song, type SongLoop } from './song';

/** Slack for a note that ends a hair into a bar: it does not need that bar. */
const HAIR = 1e-3;
const tidy = (beat: number) => Math.round(beat * 1e6) / 1e6;

/**
 * The nearest line of a grid to a beat played, or the beat itself without a grid. In a loop, a note played just
 * ahead of the loop's end was meant for its start, and goes there.
 */
export function quantizeBeat(beat: number, grid: number, loop?: SongLoop): number {
  if (grid <= 0) return beat;
  const at = Math.max(0, Math.round(beat / grid) * grid);
  return loop && beat < loop.end && at >= loop.end ? loop.start : at;
}

/**
 * The song with a recorded note on a track; its start is in beats from the start of the song. It goes into the clip
 * that is there already, in the round playing then if that clip repeats. Where there is none, the last clip made by
 * this take is made longer, or a new one is added, in whole bars as far as other clips leave room.
 * own: the ids of the clips this take has added; newId: the id for another; into: the clip to record in, if it is there.
 */
export function recordNote(s: Song, trackId: string, note: Note, own: readonly string[], newId: string, into?: string): Song {
  const track = s.tracks.find(t => t.id === trackId);
  if (!track) return s;
  const { start } = note, bar = s.beatsPerBar;
  const barEnd = Math.max(Math.floor(start / bar) + 1, Math.ceil((start + note.length) / bar - HAIR)) * bar;
  const end = Math.min(barEnd, ...track.clips.filter(c => c.start > start).map(c => c.start));

  // The clip asked for, or else the one drawn on top, if several lie here
  const here = track.clips.filter(c => c.start <= start && start < c.start + c.length);
  const under = here.find(c => c.id === into) ?? here[here.length - 1];
  const before = track.clips.filter(c => c.start + c.length <= start).sort((a, b) => b.start + b.length - a.start - a.length)[0];
  const clip = under ?? (before && own.includes(before.id) ? before : undefined);
  if (clip && (under || !clip.loop)) {
    const at = start - clip.start;
    const length = own.includes(clip.id) && !clip.loop ? Math.max(clip.length, end - clip.start) : clip.length;
    return putClip(s, trackId, { ...clip, length, notes: [...clip.notes, { ...note, start: tidy(clip.loop ? at % clip.loop : at) }] });
  }
  const from = Math.max(Math.floor(start / bar) * bar, before ? before.start + before.length : 0);
  return putClip(s, trackId, { id: newId, kind: 'notes', start: from, length: end - from, notes: [{ ...note, start: tidy(start - from) }] });
}
