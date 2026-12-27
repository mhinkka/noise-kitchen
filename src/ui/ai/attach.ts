// Attaching files to what is typed for the assistant: reads each, tells its kind by what is in it, and puts it in the draft, or says why it
// cannot be taken. Nothing is sent, opened or changed by it. See decisions 74 and 75.
import { binarySize, MAX_BINARY, MAX_FILES, MAX_FILE_NAME, MAX_PDF_BYTES, MAX_TEXT, songToRead, tidyFileName, trackerToRead, type Attached, type Content } from '../../core/ai/attachments';
import { madeUpWord } from '../../core/ai/madeUpWord';
import { bytesToBase64 } from '../../core/base64';
import { MAX_MIDI_BYTES } from '../../core/midiFile';
import { midiSongOfBytes, nameOfFile } from '../../core/midiImport';
import { readable, readPasted, readPastedText, textOfCopy, type Thing } from '../../core/pasted';
import { isTrackerName, nameOfTracker, readTracker } from '../../core/tracker/readTracker';
import { trackerSong, USUAL_WIDTH } from '../../core/tracker/trackerSong';
import { isMidiFile } from '../midiImport/midiFiles';
import { freeName } from '../savedStore';
import { upToDate } from '../songLibrary';
import type { Takes } from './assistantAccess';
import type { AttachmentStore } from './attachmentStore';
import type { DraftStore } from './draft';
import { smallerPicture, type PictureMaker } from './pictures';

/** The largest file read, in bytes: song files hold their recordings, which are left out. */
const MAX_FILE_BYTES = 60 * 1024 * 1024;

/** The bytes as text, or null if they are not text. */
function textOf(bytes: Uint8Array): string | null {
  try {
    const t = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    return t.includes('\0') ? null : t;
  } catch {
    // Older text files are not UTF-8; what is no text at all has zeros in it
    return bytes.includes(0) ? null : new TextDecoder('windows-1252').decode(bytes);
  }
}

/** Whether the bytes hold a text, looked for as they are. */
const holds = (bytes: Uint8Array, text: string) => new TextDecoder('latin1').decode(bytes).includes(text);

/** A PDF file as it is sent, or why it cannot be. */
async function readPdf(f: File, takes: Takes): Promise<Content | { error: string }> {
  if (!takes.pdf) return { error: 'PDF files can be attached only with a Claude API key. Attach a picture of the page, or its text.' };
  if (f.size > MAX_PDF_BYTES) return { error: 'That PDF file is over 5 MB. Attach the pages it is about.' };
  const bytes = new Uint8Array(await f.arrayBuffer());
  if (!holds(bytes.subarray(0, 1024), '%PDF-')) return { error: 'That is not a PDF file, or it is broken.' };
  return holds(bytes, '/Encrypt') ? { error: 'That PDF file is protected, so the assistant cannot read it.' } : { kind: 'pdf', data: bytesToBase64(bytes) };
}

/** A tracker file as a song to read, why it cannot be, or null if the bytes are none. */
function trackerContent(bytes: Uint8Array, name: string): Content | { error: string } | null {
  const m = readTracker(bytes, name), t = m && ('error' in m ? m : trackerSong(m, USUAL_WIDTH));
  return t && ('error' in t ? t : { kind: 'tracker', song: trackerToRead(t, t.module.title || nameOfTracker(name)) });
}

/** What something copied holds, for the assistant: the file of a song or an instrument, or modules, a track or clips. */
function contentOf(thing: Thing): Content {
  const x = readable(thing);
  return x.kind === 'song' ? { kind: 'song', song: upToDate(x.song) } : x;
}

/** The names under which what is pasted into the question is attached. */
const COPY_NAMES: Record<Thing['kind'], string> = { song: 'Copied song', instrument: 'Copied instrument', modules: 'Copied modules', track: 'Copied track', clips: 'Copied clips' };
/** Whether a pasted text looks like something copied in the app, which is better attached than put into the question. */
export const looksCopied = (text: string) => /^\s*\{\s*"format":\s*"(noise-kitchen|modsynth)-/.test(text) || /^\s*https?:\/\/\S+#[ps][zj][\w-]+\s*$/.test(text);
/** Such a text as a file to attach; one that cannot be read, as it is. */
export async function copiedFile(text: string): Promise<File> {
  const got = await readPastedText(text);
  return 'error' in got ? new File([text], 'Pasted text') : new File([textOfCopy(got.thing, '')], COPY_NAMES[got.thing.kind]);
}

/** What a file holds, or why it cannot be attached. picture: what makes a picture small enough (Strategy). */
export async function readContent(f: File, takes: Takes = { pictures: true, pdf: true }, picture: PictureMaker = smallerPicture): Promise<Content | { error: string }> {
  if (isMidiFile(f)) {
    const m = midiSongOfBytes(new Uint8Array(await f.slice(0, MAX_MIDI_BYTES + 1).arrayBuffer()));
    return 'error' in m ? m : { kind: 'midi', song: songToRead(m, nameOfFile(f.name)) };
  }
  // Some systems call tracker files audio too
  if (/^(audio|video)\//.test(f.type) && !isTrackerName(f.name)) return { error: 'The assistant cannot hear recordings. To use it in the song, drop it on the tracks.' };
  if (f.size > MAX_FILE_BYTES) return { error: 'That file is too large.' };
  if (f.type === 'application/pdf' || /\.pdf$/i.test(f.name)) return readPdf(f, takes);
  // An SVG picture is text, and is read as that
  if (/^image\/(?!svg)/.test(f.type)) {
    if (!takes.pictures) return { error: 'Pictures cannot be sent to the assistant here.' };
    return picture(f).catch(() => ({ error: 'This browser cannot read that picture. Try a PNG or JPEG file.' }));
  }
  const bytes = new Uint8Array(await f.arrayBuffer()), text = textOf(bytes);
  if (text === null) return trackerContent(bytes, f.name) ?? { error: 'That is not a kind of file the assistant can read. It takes text, songs, instruments, MIDI and tracker files, pictures and PDF files.' };
  const copied = readPasted(text);
  if ('thing' in copied) return contentOf(copied.thing);
  if (!text.trim()) return { error: 'That file is empty.' };
  return text.length > MAX_TEXT ? { error: 'That text is too long. Attach the part it is about.' } : { kind: 'text', text };
}

/** What attach may be told. waiting: the files sent but not read yet; takes: what can be sent now; picture: what makes a picture small enough. */
export interface AttachOptions { waiting?(): readonly Attached[]; takes?: Takes; picture?: PictureMaker }

/** Adds files to the draft, each under a name that no other in the conversation has. */
export async function attach(files: readonly File[], draft: DraftStore, store: AttachmentStore, { waiting = () => [], takes, picture }: AttachOptions = {}): Promise<void> {
  const problems: string[] = [];
  draft.setProblem('');
  await store.ready();
  for (const f of files) {
    const c = await readContent(f, takes, picture).catch(() => ({ error: 'That file could not be read.' }));
    if ('error' in c) { problems.push(`${f.name}: ${c.error}`); continue; }
    if (draft.files.length >= MAX_FILES) { problems.push(`A question can have ${MAX_FILES} files. The rest were left out.`); break; }
    const others = [...store.files, ...draft.files, ...waiting()];
    const file: Attached = { ...c, name: freeName(tidyFileName(f.name), others.map(x => x.name), MAX_FILE_NAME), tag: madeUpWord() };
    if (binarySize([file]) && binarySize([...others, file]) > MAX_BINARY) { problems.push(`${f.name}: This conversation has as many pictures and PDF files as it can hold. Clear it to start afresh.`); continue; }
    draft.addFiles([file]);
  }
  if (problems.length) draft.setProblem(problems.join('\n'));
}
