// Keeping recordings for audio clips in the browser, and putting stored samples on tracks: files dropped on a track, and takes from the microphone. They go into the same store
// as the samples of instruments (audio/samples.ts), which is limited, so the person is told when one could not be kept or room runs short.
import { encodeBuffer } from '../../audio/Recorder';
import { addSample, getBuffer, MAX_BYTES, sampleName } from '../../audio/samples';
import { isTrackerName } from '../../core/tracker/readTracker';
import { isMidiFile } from '../midiImport/midiFiles';
import { exportName } from '../../core/fileName';
import { saveFile } from '../download';
import { audioClip } from '../../core/audioClips';
import { putClip } from '../../core/song';
import type { SongEdits } from './songEdits';

/** File names of audio formats browsers can play, for files whose type the browser does not say. */
const AUDIO_NAME = /\.(wav|wave|mp3|ogg|oga|opus|flac|m4a|aac|webm|aif|aiff)$/i;

/** The same for the browser's dialog for choosing files. */
export const AUDIO_FILES = 'audio/*,.wav,.mp3,.ogg,.opus,.flac,.aif,.aiff,.m4a';

/** Whether a file is audio to put on a track, rather than a MIDI or tracker file, whose type may say audio too, or something else. */
export const isAudioFile = (f: File) => !isMidiFile(f) && !isTrackerName(f.name) && (f.type.startsWith('audio/') || AUDIO_NAME.test(f.name));

/** A recording kept: its sample id and length. warning: what the person should know, as when it is kept only until the page is closed. */
export interface KeptTake { sample: string; secs: number; warning?: string }

/** Below this much free room in the browser's storage, the person is told. */
const LOW_ROOM = 50 * 1024 * 1024;

/** Asks the browser once to keep what is stored even when space runs short, which it may grant without asking. */
let askedToPersist = false;
function persistOnce() {
  if (askedToPersist) return;
  askedToPersist = true;
  void navigator.storage?.persist?.().catch(() => false);
}

/** How much room is left in the browser's storage, in bytes, if it says. */
export async function roomLeft(): Promise<number | undefined> {
  try {
    const e = await navigator.storage?.estimate?.();
    return e?.quota !== undefined && e.usage !== undefined ? e.quota - e.usage : undefined;
  } catch { return undefined; }
}

/** Keeps audio bytes as a recording, named `name`, in a category if one is given. Throws an Error that says why, for one too large or not audio. */
export async function keepTake(ctx: BaseAudioContext, name: string, bytes: ArrayBuffer, category?: string): Promise<KeptTake> {
  persistOnce();
  const { id, saved } = await addSample(ctx, name, bytes, { category });
  const buffer = await getBuffer(ctx, id);
  if (!buffer) throw new Error(`“${name}” could not be read.`);
  const left = await roomLeft();
  const warning = !saved
    ? 'This browser would not store the recording, so it lasts only until the page is closed. Save the song as a file to keep it.'
    : left !== undefined && left < LOW_ROOM ? `The browser has only ${Math.max(0, Math.round(left / 1048576))} MB of room left for recordings. Save songs with recordings as files, and delete what you no longer need.` : undefined;
  return { sample: id, secs: buffer.duration, ...(warning ? { warning } : {}) };
}

/** Keeps an audio file, as one dropped on a track. */
export async function keepAudioFile(ctx: BaseAudioContext, f: File, category?: string): Promise<KeptTake> {
  if (f.size > MAX_BYTES) throw new Error(`${f.name} is ${(f.size / 1048576).toFixed(1)} MB; a recording can be at most ${MAX_BYTES / 1048576} MB.`);
  return keepTake(ctx, f.name, await f.arrayBuffer(), category);
}

/** Where a file was dropped: the track under it, and the beat, already snapped to the grid. */
export interface DropPlace { trackId: string; beat: number }

/**
 * Puts an audio file dropped on the timeline on its track, as an audio clip that starts where it was dropped, in one undo step.
 * say: tells the person what happened, or why it could not.
 */
export async function placeAudioFile(ctx: BaseAudioContext, f: File, at: DropPlace, edits: SongEdits, say: (text: string) => void) {
  say(`Loading ${f.name}…`);
  try {
    const kept = await keepAudioFile(ctx, f);
    edits.change(s => putClip(s, at.trackId, audioClip(s, at.beat, kept)), `Put the recording “${f.name}” on a track`);
    say(kept.warning ?? `Put ${f.name} on the track as a recording. If it is a loop, right-click it and choose Fit to the song’s tempo.`);
  } catch (e) {
    say(e instanceof Error ? e.message : `${f.name} could not be loaded.`);
  }
}

/** A stored sample as a recording for a clip, or undefined if it cannot be played. say: tells the person so. */
export async function sampleTake(ctx: BaseAudioContext, id: string, say: (text: string) => void): Promise<KeptTake | undefined> {
  const buffer = await getBuffer(ctx, id);
  if (!buffer) { say('This sample could not be read.'); return undefined; }
  return { sample: id, secs: buffer.duration };
}

/** Saves a recording as a WAV file, in stereo if it was recorded so, named after it. say: tells the person why it could not be. */
export async function saveTakeFile(ctx: BaseAudioContext, sample: string, say: (text: string) => void) {
  const buffer = await getBuffer(ctx, sample);
  if (!buffer) { say('This recording is not in this browser.'); return; }
  const wav = encodeBuffer(buffer, { format: 'wav16', mono: buffer.numberOfChannels < 2, kbps: 0, waitForSound: false, prefix: '' });
  try { await saveFile(exportName(sampleName(sample) ?? 'recording', 'recording', 'wav', new Date()), wav); }
  catch { say('The file could not be saved.'); }
}
