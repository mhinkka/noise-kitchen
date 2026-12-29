// What becomes of the notes of a clip that the user makes shorter: those past its new end go, as they would come back unasked for if it was made longer
// again. Pure rules, for the ends of clips on the timeline and its keys. See decision 190.
import { linkedTo } from './clipLinks';
import { playedBeats } from './notes';
import { everyTake } from './noteTakes';
import { mapClips } from './slots';
import type { Clip, Song } from './song';
import { placedClips } from './timeline';

/** How far the notes of a clip are played by it, or by any clip linked to it, which holds the same notes but has its own length. */
const reachOf = (s: Song, c: Clip) => Math.max(...[c, ...linkedTo(s, c)].map(playedBeats));

/** A clip without the notes that start at a beat or later. One that only reaches over it ends there. */
function endedAt(c: Clip, end: number): Clip {
  const notes = c.notes.filter(n => n.start < end - 1e-6).map(n => (n.start + n.length > end + 1e-6 ? { ...n, length: end - n.start } : n));
  return notes.length === c.notes.length && notes.every((n, i) => n === c.notes[i]) ? c : { ...c, notes };
}

/** The song after some clips were given another length, without the notes past the end of those that play less than before. */
export function withoutNotesPast(before: Song, after: Song, ids: readonly string[]): Song {
  const was = new Map(placedClips(before, ids).map(p => [p.clip.id, reachOf(before, p.clip)])), ends = new Map<string, number>();
  for (const { clip } of placedClips(after, ids)) {
    const end = reachOf(after, clip);
    if (end < (was.get(clip.id) ?? 0) - 1e-6 && everyTake(clip, x => endedAt(x, end)) !== clip) ends.set(clip.id, end);
  }
  return ends.size ? { ...after, tracks: after.tracks.map(t => mapClips(t, c => (ends.has(c.id) ? everyTake(c, x => endedAt(x, ends.get(c.id)!)) : c))) } : after;
}
