// Songs saved in this browser, and song files: reading, writing, export and import. The Song properties
// dialog and the Song menu use these. (The song being worked on is kept by songStore.ts.)
import { sanitizeSong, updateInstruments, type Song } from '../core/song';
import { withBuiltinGm } from '../presets';
import { EXAMPLE_SONGS } from '../songs';
import { embedSongSamples } from './fileSamples';
import { sameName, SavedStore } from './savedStore';

const FORMAT = 'noise-kitchen-song', VERSION = 1;

/** A song read back, checked; its built-in instruments get their General MIDI programs if it is from before those. */
const readSong = (x: unknown) => { const s = sanitizeSong(x); return s && updateInstruments(s, withBuiltinGm); };

/** The songs saved in this browser. */
export const savedSongs = new SavedStore<Song>('modsynth.songs.v1', 'song', readSong);

/** The song without the changes made to it: as last saved in this browser, or as the example song it is. Undefined if it is neither; songs are known by their names. */
export function unchangedSong(song: Song): Song | undefined {
  const name = song.name?.trim() ?? '', saved = savedSongs.find(name);
  return saved ? { ...saved.value, name: saved.name } : EXAMPLE_SONGS.find(x => sameName(x.name, name))?.make();
}

/** Song file text. Uploaded samples its instruments use are embedded, so the file is self-contained. */
export async function songToFile(song: Song) {
  return JSON.stringify({ format: FORMAT, version: VERSION, song, ...await embedSongSamples(song) }, null, 1);
}

/** The song in a song file's text, checked, with its samples still to be loaded; or why it cannot be read. */
export function songFromFile(text: string): { song: Song; samples?: unknown } | { error: string } {
  const bad = { error: 'That is not a song file this app understands.' };
  let x: Record<string, unknown> | null;
  try { x = JSON.parse(text); } catch { return bad; }
  if (!x || typeof x !== 'object') return bad;
  if (x.format !== FORMAT) {
    return Array.isArray(x.modules) || x.format === 'modsynth-instrument'
      ? { error: 'That is an instrument, not a song. Import it in Instrument properties.' } : bad;
  }
  if (typeof x.version === 'number' && x.version > VERSION) return { error: 'That song was saved by a newer version of Noise Kitchen. Reload the app to update it.' };
  const song = readSong(x.song);
  return song ? { song, samples: x.samples } : bad;
}
