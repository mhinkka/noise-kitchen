// Making notes from the melody of a recording on the timeline: listens to it in a worker, and writes the notes on a new track below it.
import { sampleName } from '../../audio/samples';
import { soundAnalysis } from '../../audio/soundAnalysis';
import { withMelodyTrack } from '../../core/melodyTrack';
import type { Song } from '../../core/song';
import { PRESETS } from '../../presets';
import { getSettings } from '../settings';
import type { SongEdits } from './songEdits';

/** What plays the notes at first: a sound with a clear pitch, close to what most people hum to. */
const PLAYS_IT = 'Electric grand piano';

/** Writes the melody of a clip's recording. song: gives the song as it is once the listening is done. onMade: is given the new clip, right before the song has it. */
export async function melodyFromTake(ctx: BaseAudioContext, { clipId, sample }: { clipId: string; sample: string }, song: () => Song, edits: SongEdits, flash: (text: string) => void, onMade: (clipId: string) => void) {
  flash('Listening for the melody…');
  const melody = await soundAnalysis.melody(ctx, sample).catch(() => null);
  if (!melody) { flash('No melody could be followed. It works for one voice at a time: humming, singing, whistling or one instrument, without much noise.'); return; }
  const instrument = (PRESETS.find(p => p.name === PLAYS_IT) ?? PRESETS[0]), name = `Melody of ${sampleName(sample) ?? 'a recording'}`;
  const made = withMelodyTrack(song(), clipId, melody, name, { ...instrument.patch, name: instrument.name }, getSettings().trackPalette);
  if (!made) { flash('The part of the recording that this clip plays has no notes that could be followed.'); return; }
  onMade(made.clip);
  edits.change(() => made.song, 'Made notes from a melody');
  flash(`Wrote ${made.notes} notes on a new track, each where it is heard in the recording. Play both together to check them.`);
}
