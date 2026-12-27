// The text of a song's and an instrument's file, which is also what copying one puts on the clipboard: writing it, and reading it back with every check.
// Pure rules; ui/songLibrary.ts and ui/library.ts make the files, with the samples in them, and core/pasted.ts reads what is pasted.
import { withoutLines } from './automation';
import { sanitize } from './patch';
import { sanitizeSong, type Song } from './song';
import type { Patch } from './types';

/** The kind of a file, as it says itself, and the newest version of it that can be read. */
export interface FileKind { format: string; version: number }
export const SONG_FILE: FileKind = { format: 'noise-kitchen-song', version: 1 };
export const INSTRUMENT_FILE: FileKind = { format: 'noise-kitchen-instrument', version: 2 };
/** What instrument files said they were before the app had its name. */
const OLD_INSTRUMENT = 'modsynth-instrument';

/** An instrument and its name. */
export interface NamedInstrument { name: string; patch: Patch }

/** What a song's file says, but for its samples. */
export const songFields = (song: Song) => ({ ...SONG_FILE, song });
/** What an instrument's file says, but for its samples. The lines its knobs follow belong to the song it is in. */
export const instrumentFields = ({ name, patch }: NamedInstrument) => ({ ...INSTRUMENT_FILE, name, patch: withoutLines(patch) });

type Fields = Record<string, unknown>;
/** Whether a file is an instrument's: also an old one, or a bare patch. */
export const isInstrumentFile = (x: Fields) => x.format === INSTRUMENT_FILE.format || x.format === OLD_INSTRUMENT || (x.format === undefined && Array.isArray(x.modules) && Array.isArray(x.cables));
/** Whether a file is of a newer version than this app reads. */
export const isNewer = (x: Fields, { version }: FileKind) => typeof x.version === 'number' && x.version > version;

/** The song in a song's file; null if it is damaged. */
export const songIn = (x: Fields): Song | null => sanitizeSong(x.song);
/** The instrument in a file, or a bare patch; null if it is damaged or empty. */
export function instrumentIn(x: Fields): NamedInstrument | null {
  const patch = sanitize(x.format === undefined ? x : x.patch);
  if (!patch?.modules.length) return null;
  return { name: typeof x.name === 'string' && x.name.trim() ? x.name.trim().slice(0, 60) : 'Imported instrument', patch };
}
