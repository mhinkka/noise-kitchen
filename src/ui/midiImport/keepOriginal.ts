// Saves a song opened from a MIDI file as it is, before the assistant improves it, as a song of its own in the browser: to compare the two.
import type { Song } from '../../core/song';
import { freeName, MAX_SAVED_NAME, type SavedStore } from '../savedStore';
import { savedSongs } from '../songLibrary';

/** What stands after the song's name. */
const ENDING = ' (original)';

/** The name the original of a song gets: one that is free among those taken, so that nothing is ever saved over. */
export const originalName = (name: string, taken: readonly string[]) => freeName(name.trim() || 'Untitled song', taken, MAX_SAVED_NAME, ENDING);

/** Saves the original and returns its name, or null if the browser had no room for it. */
export function keepOriginal(song: Song, store: Pick<SavedStore<Song>, 'read' | 'save'> = savedSongs): string | null {
  const name = originalName(song.name ?? '', store.read().map(x => x.name));
  return store.save(name, { ...song, name }) ? name : null;
}
