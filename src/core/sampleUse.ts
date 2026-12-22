// Where a song uses a sample: the clips that play it, and the instruments that hold it in a SAMPLER. Pure rules.
import { trackName, type Song } from './song';
import { sampleIds } from './subpatch';

/** The use of a sample on one track: how many clips play it, and whether its instrument does. */
export interface SampleUse { track: string; clips: number; instrument: boolean }

/** The tracks that use a sample, in their order. */
export const sampleUses = (s: Song, id: string): SampleUse[] => s.tracks
  .map(t => ({ track: trackName(t), clips: t.clips.filter(c => c.audio?.sample === id).length, instrument: sampleIds(t.instrument).includes(id) }))
  .filter(u => u.clips || u.instrument);

/** One such use in words. */
export const usedText = ({ track, clips, instrument }: SampleUse) =>
  `${track}: ${[clips && `${clips} ${clips === 1 ? 'clip' : 'clips'}`, instrument && 'its instrument'].filter(Boolean).join(' and ')}`;
