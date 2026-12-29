// Songs saved in this browser, and song files: reading, writing, export and import. The Song properties
// dialog and the Song menu use these. (The song being worked on is kept by songStore.ts.)
import { isInstrumentFile, isNewer, SONG_FILE, songFields, songIn } from '../core/fileText';
import { sameNotes } from '../core/origin';
import { sanitizeSong, updateInstruments, type Song } from '../core/song';
import { ownSong, songName } from '../core/songShare';
import { exampleNamed, exampleOf, isExample } from '../songs';
import { songWithSamples } from './fileSamples';
import { toldInstrument } from './library';
import { orReplace } from './replaceMine';
import { SavedStore } from './savedStore';

/** The songs saved in this browser. All are the user's own. */
export const savedSongs = new SavedStore<Song>('modsynth.songs.v1', 'song', x => { const s = sanitizeSong(x); return s && updateInstruments(s.example ? ownSong(s) : s, toldInstrument); });

/** A song under a name saved in this browser. */
export function savedSong(name: string): Song | undefined {
  const saved = savedSongs.find(name);
  return saved && { ...saved.value, name: saved.name };
}

/** A song that older versions did not mark as an example or as the user's own, marked. isExample: whether it is the example of its name. */
function told(s: Song, isExample: (example: Song) => boolean): Song {
  const song = updateInstruments(s, toldInstrument), example = song.example === undefined && exampleNamed(song.name);
  return example ? { ...song, example: isExample(example.make()) && example.name } : song;
}

/** A song from a file, a link or a copy. One from before that has the name of an example is that example if it has the same notes, and else the user's own. */
export const upToDate = (s: Song) => told(s, example => sameNotes(s, example));

/**
 * The song that was open. One from before that has the name of an example is taken for the example, unless its notes are those of the user's
 * own that is saved under the name. If that is wrong nothing is lost, as saving it over theirs has to be asked for (songDialog.tsx).
 */
export const reopened = (s: Song) => told(s, example => {
  const mine = savedSong(example.name!);
  return !mine || !sameNotes(s, mine) || sameNotes(s, example);
});

/** The song without the changes made to it: an example as it came, and any other as last saved in this browser. Undefined if it is neither. */
export function unchangedSong(song: Song): Song | undefined {
  const example = exampleOf(song);
  return example ? example.make() : savedSong(song.name ?? '');
}

/** Why a song cannot be saved under the name it has, for the user, or nothing to say where it has none yet; undefined if it can. */
export function songWaits(song: Song): string | undefined {
  if (!song.name?.trim()) return '';
  return isExample(song) ? `“${songName(song)}” is an example song. Give it a name of your own to save it${orReplace(savedSongs, songName(song))}.` : undefined;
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

/** The song that a name in an address means: the example song, so that a link opens the same song for everybody, or one saved in this browser. mine: only one saved here. */
export const songNamed = (name: string, mine = false): Song | undefined => (mine ? undefined : exampleNamed(name)?.make()) ?? savedSong(name);
