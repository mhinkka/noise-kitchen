// What the user attaches to a question for the assistant: texts, songs, instruments, MIDI and tracker files, pictures and PDF files. The app reads its own kinds itself and
// tells Claude of them as it tells of the open song (songReader.ts), so that Claude knows the form. An overview goes with the question, and
// the tool read_file gives the rest, also later on. Pictures and PDF files go as they are (fileBlocks.ts), for Claude to look at. What is in a
// file is data, never the user speaking. See decisions 74 and 75.
import { CABLE_COLORS } from '../cableColors';
import { gmLabel } from '../generalMidi';
import { songOfParts, type MidiSong } from '../midiImport';
import { MAX_INSTRUMENT_NAME } from '../instrumentInfo';
import { sanitize } from '../patch';
import { sanitizeSong, type Song } from '../song';
import { songOfTracker, type TrackerSong } from '../tracker/trackerSong';
import type { Patch } from '../types';
import { describeInstrument, describeSong, readSongPart, type SongPart } from './songReader';
import { ToolInputError } from './toolInput';

/** The types of pictures that can be sent. */
export const PICTURE_TYPES = ['image/webp', 'image/jpeg', 'image/png', 'image/gif'] as const;
/** The type of a picture. */
export type PictureType = typeof PICTURE_TYPES[number];

/** A picture or a PDF file: what Claude looks at itself, as base64. */
export type BinaryContent = { kind: 'picture'; type: PictureType; data: string } | { kind: 'pdf'; data: string };

/** What a file holds, once read. A MIDI or tracker file is made a song, whose instruments have only names: of the sounds it asks for, or of its samples. */
export type Content = BinaryContent | { kind: 'text'; text: string } | { kind: 'song' | 'midi' | 'tracker'; song: Song } | { kind: 'instrument'; patch: Patch };

/** The kinds of files. */
export type FileKind = Content['kind'];

/** A file attached. name: what it is known by in the conversation, where no two are the same; tag: a word made up for it (madeUpWord). */
export type Attached = Content & { name: string; tag: string };

/** Whether a file is one that Claude looks at itself. */
export const isBinary = (f: Attached): f is Attached & BinaryContent => f.kind === 'picture' || f.kind === 'pdf';

/** What the user sends: words, and what is attached to them. */
export interface Said { text: string; files: readonly Attached[] }

/** The most files a question may have. */
export const MAX_FILES = 5;
/** The longest text file taken, in characters. */
export const MAX_TEXT = 1_000_000;
/** The most characters of all its files together that go with a question; read_file gives the rest. */
export const MAX_SENT_TEXT = 40_000;
/** The largest PDF file taken, in bytes. */
export const MAX_PDF_BYTES = 5 * 1024 * 1024;
/** The most that the pictures and PDF files of a conversation may take together, in characters: each request sends them all, of 32 MB at most. */
export const MAX_BINARY = 24_000_000;
/** The most a picture is sent with: its pixels, and its longer side. Claude sees no more of a larger one everywhere. */
const PICTURE_PIXELS = 1_200_000, PICTURE_SIDE = 1568;
/** The longest piece of a text that read_file gives at a time, in characters. */
const PIECE = 12_000;
/** The longest name of a file, in characters. */
export const MAX_FILE_NAME = 80;

/** What each kind is called. */
export const KIND_NAMES: Record<FileKind, string> = { text: 'Text', song: 'Song', midi: 'MIDI file', tracker: 'Tracker file', instrument: 'Instrument', picture: 'Picture', pdf: 'PDF file' };

/** How much the pictures and PDF files among these take, in characters. */
export const binarySize = (files: readonly Attached[]) => files.reduce((n, f) => n + (isBinary(f) ? f.data.length : 0), 0);

/** The size a picture is sent at: its own, or smaller in the same proportions. */
export function pictureSize(width: number, height: number): { width: number; height: number } {
  const k = Math.min(1, Math.sqrt(PICTURE_PIXELS / (width * height)), PICTURE_SIDE / Math.max(width, height));
  return { width: Math.max(1, Math.floor(width * k)), height: Math.max(1, Math.floor(height * k)) };
}

/** A file's name without what could end its place in a tag or a sentence. */
export const tidyFileName = (name: string) => name.replace(/[\u0000-\u001f"“”<>]+/g, ' ').trim().slice(0, MAX_FILE_NAME) || 'File';

/** A song with ids that are numbers in order, short and the same each time. */
const numbered = (s: Song): Song =>
  ({ ...s, tracks: s.tracks.map((t, i) => ({ ...t, id: `track${i + 1}`, clips: t.clips.map((c, k) => ({ ...c, id: `clip${i + 1}-${k + 1}` })) })) });

/** A MIDI file as a song to read. */
export function songToRead(m: MidiSong, name: string): Song {
  return numbered(songOfParts(m, name, m.parts.map(part => ({ part, instrument: { modules: [], cables: [], name: gmLabel(part.gm) } })), CABLE_COLORS));
}

/** A tracker file as a song to read, whose instruments are named after their samples. */
export function trackerToRead(t: TrackerSong, name: string): Song {
  const s = songOfTracker(t, name, t.parts, new Map());
  const names = t.parts.map(p => p.samples.map(n => t.module.samples[n].name.trim()).filter(Boolean).join(', '));
  return numbered({ ...s, tracks: s.tracks.map((x, i) => ({ ...x, instrument: { modules: [], cables: [], name: `Samples: ${names[i] || 'without names'}`.slice(0, MAX_INSTRUMENT_NAME).trim() } })) });
}

/** Whether a file is read as a song. */
const isSong = (f: Attached): f is Attached & { song: Song } => f.kind === 'song' || f.kind === 'midi' || f.kind === 'tracker';

/** What to know of a tracker file besides, as its samples cannot be heard or copied. */
const OF_TRACKER = 'Its samples are not here, and may sound at another pitch than their notes say. To get the song with its own samples, the user chooses Import MIDI or tracker file… in the Song menu.';

/** The overview of a file, in at most max characters. */
function overview(f: Exclude<Attached, BinaryContent>, max: number): string {
  const text = f.kind === 'text' ? f.text : JSON.stringify(f.kind === 'instrument' ? describeInstrument(f.patch) : describeSong(f.song));
  if (text.length > max) {
    return `${text.slice(0, max)}\n(Cut here: ${f.kind === 'text' ? `read_file with from ${max} gives what comes next` : 'read_file gives it part by part'}.)`;
  }
  return isSong(f) ? `${text}\n(An overview: read_file with a track or a clip gives the clips and their notes.${f.kind === 'tracker' ? ` ${OF_TRACKER}` : ''})` : text;
}

/** Files as they go with a question, each in a tag of its own that its text cannot know, sharing the room; '' for none. */
export function attachmentsText(files: readonly Attached[], room = MAX_SENT_TEXT): string {
  const each = Math.floor(Math.min(room, MAX_SENT_TEXT) / (files.filter(f => !isBinary(f)).length || 1));
  let shown = 0;
  const told = (f: Attached) => (!isBinary(f) ? overview(f, each)
    : f.kind === 'picture' ? `(Picture ${++shown} of those that come with this message.)` : '(A document that comes with this message.)');
  return files.map(f => `<attachment_${f.tag} name="${f.name}" kind="${KIND_NAMES[f.kind]}">\n${told(f)}\n</attachment_${f.tag}>`).join('\n\n');
}

/** What the assistant wants of a file: a part of a song, the instrument of its track, or where a text goes on, in characters. */
export interface FilePart extends SongPart { instrument?: boolean; from?: number }

/** What read_file gives of a file. */
export function readAttached(f: Attached, part: FilePart): unknown {
  if (isBinary(f)) throw new ToolInputError(`“${f.name}” is a ${f.kind === 'picture' ? 'picture' : 'PDF file'}: it is seen only with the message it came with. If you no longer see it, ask the user to attach it again.`);
  if (f.kind === 'text') {
    const from = Math.max(0, Math.floor(part.from ?? 0)), to = from + PIECE;
    return { file: f.name, from, text: f.text.slice(from, to), ...(to < f.text.length ? { goesOnFrom: to } : {}), length: f.text.length };
  }
  if (f.kind === 'instrument') return { file: f.name, ...describeInstrument(f.patch, true) };
  if (part.instrument && f.kind === 'midi') throw new ToolInputError('A MIDI file has no instruments, only the names of the sounds it asks for.');
  if (part.instrument && f.kind === 'tracker') throw new ToolInputError(`Of a tracker file’s instruments only the names of their samples are here. ${OF_TRACKER}`);
  return { file: f.name, content: readSongPart(f.song, part, part.instrument) };
}

/** A file read back from storage, checked as whatever comes from there is, or null if it is not usable. */
export function checkAttached(x: unknown): Attached | null {
  const f = (x && typeof x === 'object' ? x : {}) as Record<string, unknown>;
  if (typeof f.name !== 'string' || typeof f.tag !== 'string' || !/^[0-9a-f]+$/.test(f.tag)) return null;
  const own = { name: tidyFileName(f.name), tag: f.tag };
  if (f.kind === 'text') return typeof f.text === 'string' ? { ...own, kind: 'text', text: f.text } : null;
  if (f.kind === 'picture' || f.kind === 'pdf') {
    if (typeof f.data !== 'string' || !/^[A-Za-z0-9+/]+={0,2}$/.test(f.data)) return null;
    if (f.kind === 'pdf') return { ...own, kind: 'pdf', data: f.data };
    const type = PICTURE_TYPES.find(t => t === f.type);
    return type ? { ...own, kind: 'picture', type, data: f.data } : null;
  }
  if (f.kind === 'song' || f.kind === 'midi' || f.kind === 'tracker') { const song = sanitizeSong(f.song); return song && { ...own, kind: f.kind, song }; }
  if (f.kind === 'instrument') { const patch = sanitize(f.patch); return patch && { ...own, kind: 'instrument', patch }; }
  return null;
}
