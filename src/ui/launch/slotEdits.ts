// Lets what edits clips of the timeline, such as the piano roll, work on a clip of the grid: it gets the song of core/slotSong.ts, and edits that write
// back into the real one.
import { useMemo } from 'react';
import { changeInSlot, slotSong } from '../../core/slotSong';
import type { Song } from '../../core/song';
import type { SongEdits } from '../tracks/songEdits';

/** Edits of the song around one clip of the grid. */
export const slotEdits = (edits: SongEdits, clipId: string): SongEdits => ({
  begin: edits.begin,
  set: fn => edits.set(s => changeInSlot(s, clipId, fn)),
  change: (fn, label) => edits.change(s => changeInSlot(s, clipId, fn), label),
});

/** The song and the edits for a clip, wherever it is. slot: whether it is in the grid. */
export function useClipHome(song: Song, edits: SongEdits, clipId: string | null): { song: Song; edits: SongEdits; slot: boolean } {
  const own = useMemo(() => (clipId ? slotSong(song, clipId) : undefined), [song, clipId]), slot = !!own;
  const into = useMemo(() => (slot && clipId ? slotEdits(edits, clipId) : edits), [slot, clipId, edits]);
  return { song: own ?? song, edits: into, slot };
}
