// Making notes from the melody, the drums or the bass of a recording on the timeline: listens to it in a worker, and writes the notes on a new track below it.
import { sampleName } from '../../audio/samples';
import { soundAnalysis } from '../../audio/soundAnalysis';
import type { Progress } from '../../audio/workerRunner';
import { bassPart, DRUM_ROWS, drumPart, wayAt, type DrumPart } from '../../core/analysis/partsHeard';
import { withHeardTrack } from '../../core/heardTrack';
import type { WrittenNotes } from '../../core/melodyBeats';
import type { Song } from '../../core/song';
import { placedClips } from '../../core/timeline';
import { PRESETS } from '../../presets';
import { getSettings } from '../settings';
import type { NotesOf } from './clipMenu';
import type { SongEdits } from './songEdits';

/** What was heard, with what is said of it after the number of notes; or why there is nothing. */
type Found = { heard: WrittenNotes; more: string } | string;
/** How each is listened for (Strategy). plays: the instrument that plays the notes at first. */
interface Listening { plays: string; name: string; find(ctx: BaseAudioContext, sample: string, bpm: number | undefined, progress: Progress): Promise<Found> }

const NO_BEAT = 'No beat that comes back evenly was found, or it is shorter than a few bars. It works for music with a steady beat.';
const named = (rows: DrumPart['rows']) => rows.map(r => DRUM_ROWS[r.row]).join(', ');

const LISTENING: Record<NotesOf, Listening> = {
  melody: {
    // A sound with a clear pitch, close to what most people hum to
    plays: 'Electric grand piano', name: 'Melody',
    async find(ctx, sample) {
      const heard = await soundAnalysis.melody(ctx, sample);
      return heard ? { heard, more: 'each where it is heard in the recording' } : 'No melody could be followed. It works for one voice at a time: humming, singing, whistling or one instrument, without much noise.';
    },
  },
  drums: {
    plays: 'GM drum kit', name: 'Drums',
    async find(ctx, sample, bpm, progress) {
      const music = await soundAnalysis.musicOf(ctx, sample, d => progress(d / 2)), way = music && wayAt(music, bpm), hits = way && await soundAnalysis.drums(ctx, sample, d => progress(0.5 + d / 2));
      if (!hits) return NO_BEAT;
      const { rows, notes } = drumPart(hits, way.beat), sure = rows.filter(r => r.sure), unsure = named(rows.filter(r => !r.sure));
      if (!notes.length) return 'No drums that come back from bar to bar were found.';
      return { heard: { notes, drums: true }, more: `${named(sure)}${unsure ? `. Left out, as it is not sure: ${unsure}` : ''}` };
    },
  },
  bass: {
    plays: 'Finger bass', name: 'Bass',
    async find(ctx, sample, bpm, progress) {
      const music = await soundAnalysis.musicOf(ctx, sample, progress), way = music && wayAt(music, bpm);
      if (!way) return NO_BEAT;
      const heard = bassPart(music.course, way.beat);
      return heard.notes.length ? { heard, more: 'some may be wrong, or an octave off' } : 'No bass that stands out was found.';
    },
  },
};

/** Writes the melody, drums or bass of a clip's recording. song: gives the song as it is once the listening is done. onMade: is given the new clip, right before the song has it. */
export async function notesFromTake(ctx: BaseAudioContext, what: NotesOf, clipId: string, song: () => Song, edits: SongEdits, flash: (text: string) => void, onMade: (clipId: string) => void) {
  const { plays, name, find } = LISTENING[what], audioOf = () => placedClips(song(), [clipId])[0]?.clip.audio, take = audioOf();
  if (!take) return;
  let told = -1;
  const progress: Progress = done => { const p = Math.floor(done * 10) * 10; if (p > told && p < 100) { told = p; flash(`Listening for the ${what}… ${p ? `${p}%` : ''}`); } };
  progress(0);
  const found = await find(ctx, take.sample, take.bpm, progress).catch(() => 'The recording could not be listened to: it may be missing from this browser.');
  if (typeof found === 'string') { flash(found); return; }
  const instrument = PRESETS.find(p => p.name === plays) ?? PRESETS[0];
  const made = withHeardTrack(song(), clipId, found.heard, `${name} of ${sampleName(take.sample) ?? 'a recording'}`, { ...instrument.patch, name: instrument.name }, getSettings().trackPalette);
  if (!made) { flash(`The part of the recording that this clip plays has no ${what} that could be written.`); return; }
  onMade(made.clip);
  edits.change(() => made.song, `Made notes from ${what === 'melody' ? 'a melody' : what === 'bass' ? 'a bass line' : 'drums'}`);
  flash(`Wrote ${made.notes} notes on a new track: ${found.more}. Play both together to check them.`);
}
