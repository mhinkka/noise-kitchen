// Joining clips of notes of a track into one, which plays what they did where they did: a gap between them becomes a rest. Recordings are joined by
// core/joinClips.ts. Pure rules. See decision 227.
import type { Harmony } from './chordFollow';
import { unlinked } from './clipLinks';
import { mergedClip } from './clipOverlap';
import { noteJoinsOf, whyNotJoinAll } from './joinClips';
import { goesOnFrom, joinedClips, playingOnly } from './noteTakes';
import { updateTrack, type Clip, type Song } from './song';
import { harmonyOf } from './songPlayback';

/** A clip as a part of one and the same take, so that the rules for the parts of takes can put it together with another. */
const asPart = (c: Clip): Clip => ({ ...unlinked(playingOnly(c)), takes: { id: 'one', now: 0, others: [] } });

/** Two clips as one. Where the second goes on right after the first, a note that was cut there is whole again. */
function oneOf(a: Clip, b: Clip, harmony: Harmony | undefined): Clip {
  const [x, y] = [asPart(a), asPart(b)];
  return goesOnFrom(x, y) ? playingOnly(joinedClips(x, y)) : mergedClip([playingOnly(a), playingOnly(b)], harmony);
}

/** What joining made. */
export interface NotesJoined {
  song: Song;
  /** The clips made, each under the id of the first of those it was made of. */
  ids: readonly string[];
}

/** The song with these clips of notes joined, on each track that has several; or why they cannot be. */
export function joinNotes(s: Song, selected: readonly string[]): NotesJoined | string {
  const joins = noteJoinsOf(s, selected), why = joins.length ? whyNotJoinAll(joins) : 'Select two or more clips of notes on one track.';
  if (why) return why;
  const song = joins.reduce((x, { track, clips }) => {
    const harmony = harmonyOf(s, track), made = clips.reduce((a, b) => oneOf(a, b, harmony));
    const one: Clip = clips.some(c => c.waves) ? { ...made, waves: true } : made;
    return updateTrack(x, track.id, t => ({ ...t, clips: t.clips.flatMap(c => (c.id === one.id ? [one] : clips.includes(c) ? [] : [c])) }));
  }, s);
  return { song, ids: joins.map(j => j.clips[0].id) };
}
