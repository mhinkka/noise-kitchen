// Records one note of an instrument as a sample of this browser, for a drum of KIT to play. The rules are in core/drumRecording.ts.
import { DRUM_CATEGORY, heldFor, madeId, madeName, soundingPart } from '../core/drumRecording';
import type { Patch } from '../core/types';
import { toPcm, writeWav } from '../core/wavFile';
import { fadedEnd, MOST_DRUM_SECS } from './drumSamples';
import { noteSound } from './noteSound';
import { addSample, loadedSample } from './samples';

/** What to record. category: that of the instrument, which says how long the note is held. */
export interface DrumRecording { name: string; instrument: Patch; category?: string; pitch: number }

/** How long a note is played at first, in seconds: most drums have died away by then. One that has not is played once more, for as long as a drum can be. */
const SHORT = 2.5;

/** The sample's id, and whether this browser keeps it. null if the instrument is silent at that note. */
export async function recordDrum(ctx: BaseAudioContext, { name, instrument, category, pitch }: DrumRecording): Promise<{ id: string; saved: boolean } | null> {
  const hold = heldFor(category), id = madeId(instrument, pitch, hold);
  if (await loadedSample(id)) return { id, saved: true };
  for (const secs of [SHORT, MOST_DRUM_SECS]) {
    const { channels, rate } = await noteSound(instrument, { pitch, vel: 1, hold, secs }, ctx.sampleRate), part = soundingPart(channels);
    const rings = !!part && part.to > channels[0].length - 0.05 * rate;
    if (secs === SHORT && (!part || rings)) continue;
    if (!part) return null;
    const [l, r] = channels.map(c => { const x = c.slice(part.from, part.to); return rings ? fadedEnd(x, rate) : x; }), same = !r || l.every((v, i) => v === r[i]);
    // One louder than a file can hold is stored softer. The ending is for addSample, which takes one off the name
    const bytes = writeWav((same ? [l] : [l, r]).map(c => toPcm(c, Math.max(1, part.peak))), rate, { root: pitch });
    return addSample(ctx, `${madeName(name, pitch)}.wav`, bytes, { id, category: DRUM_CATEGORY });
  }
  return null;
}
