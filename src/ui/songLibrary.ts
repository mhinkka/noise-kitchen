// Songs saved in this browser, and song files: reading, writing, export and import. The Song properties
// dialog and the Song menu use these. (The song being worked on is kept by songStore.ts.)
import { isInstrumentFile, isNewer, SONG_FILE, songFields, songIn } from '../core/fileText';
import { sanitizeSong, updateInstruments, type Song } from '../core/song';
import { withBuiltinGm } from '../presets';
import { EXAMPLE_SONGS } from '../songs';
import { songWithSamples } from './fileSamples';
import { sameName, SavedStore } from './savedStore';

/** A song read back, whose built-in instruments get their General MIDI programs if it is from before those. */
export const upToDate = (s: Song) => updateInstruments(s, withBuiltinGm);

/** The songs saved in this browser. */
export const savedSongs = new SavedStore<Song>('modsynth.songs.v1', 'song', x => { const s = sanitizeSong(x); return s && upToDate(s); });

/** The song without the changes made to it: as last saved in this browser, or as the example song it is. Undefined if it is neither; songs are known by their names. */
export function unchangedSong(song: Song): Song | undefined {
  const name = song.name?.trim() ?? '', saved = savedSongs.find(name);
  return saved ? { ...saved.value, name: saved.name } : EXAMPLE_SONGS.find(x => sameName(x.name, name))?.make();
}

/** Song file text. Uploaded samples its instruments use, and its recordings, are embedded, so the file is self-contained. parts: only what its clips play of the recordings. */
export async function songToFile(whole: Song, parts = false) {
  const { song, ...samples } = await songWithSamples(whole, parts);
  return JSON.stringify({ ...songFields(song), ...samples }, null, 1);
}

/** The song in a song file's text, checked, with its samples still to be loaded; or why it cannot be read. */
export function songFromFile(text: string): { song: Song; samples?: unknown } | { error: string } {
  const bad = { error: 'That is not a song file this app understands.' };
  let x: Record<string, unknown> | null;
  try { x = JSON.parse(text); } catch { return bad; }
  if (!x || typeof x !== 'object') return bad;
  if (x.format !== SONG_FILE.format) return isInstrumentFile(x) ? { error: 'That is an instrument, not a song. Import it in Instrument properties.' } : bad;
  if (isNewer(x, SONG_FILE)) return { error: 'That song was saved by a newer version of Noise Kitchen. Reload the app to update it.' };
  const song = songIn(x);
  return song ? { song: upToDate(song), samples: x.samples } : bad;
}

/** The song that a name in an address means: the example song, so that a link opens the same song for everybody, or one saved in this browser. */
export function songNamed(name: string): Song | undefined {
  const saved = savedSongs.find(name);
  return EXAMPLE_SONGS.find(x => sameName(x.name, name))?.make() ?? (saved && { ...saved.value, name: saved.name });
}
