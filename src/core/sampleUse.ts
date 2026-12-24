// Where a song uses a sample: the clips that play it, and the instruments that hold it in a SAMPLER. Pure rules.
import { trackName, type Song } from './song';
import { sampleIds } from './subpatch';
import { allClips } from './slots';
import { clipSamples } from './takeChoices';

/** The use of a sample on one track: how many clips play it, or could as another take, and whether its instrument does. */
export interface SampleUse { track: string; clips: number; instrument: boolean }

/** The tracks that use a sample, in their order. */
export const sampleUses = (s: Song, id: string): SampleUse[] => s.tracks
  .map(t => ({ track: trackName(t), clips: allClips(t).filter(c => clipSamples(c).includes(id)).length, instrument: sampleIds(t.instrument).includes(id) }))
  .filter(u => u.clips || u.instrument);

/** One such use in words. */
export const usedText = ({ track, clips, instrument }: SampleUse) =>
  `${track}: ${[clips && `${clips} ${clips === 1 ? 'clip' : 'clips'}`, instrument && 'its instrument'].filter(Boolean).join(' and ')}`;

// ── Anywhere in this browser ──────────────────────────────────────

/** Something that holds samples: where it is, in words, and which it uses. detail: more about how it uses one. track: its id, for a track of the open song. */
export interface SampleHolder { where: string; ids: ReadonlySet<string>; detail?(id: string): string; track?: string }

/** One place that uses a sample. */
export interface SamplePlace { text: string; track?: string }

/** The samples of a song, in its instruments and clips. */
export const samplesOfSong = (s: Song) => new Set(s.tracks.flatMap(t => [...sampleIds(t.instrument), ...allClips(t).flatMap(clipSamples)]));

/** The tracks of the open song, each as a holder of its own. */
export const trackHolders = (s: Song): SampleHolder[] => s.tracks.map(t => {
  const alone = { ...s, tracks: [t] };
  return { where: 'This song', ids: samplesOfSong(alone), track: t.id, detail: id => sampleUses(alone, id).map(usedText).join(', ') };
});

/** A song kept somewhere, as one holder. */
export const songHolder = (where: string, s: Song): SampleHolder => ({ where, ids: samplesOfSong(s), detail: id => sampleUses(s, id).map(usedText).join(', ') });

/** The places that use a sample, in the order of the holders. */
export const samplePlaces = (holders: readonly SampleHolder[], id: string): SamplePlace[] => holders.filter(h => h.ids.has(id))
  .map(h => ({ text: h.detail ? `${h.where}: ${h.detail(id)}` : h.where, ...(h.track ? { track: h.track } : {}) }));

/** How many places use each sample; one in none is not in it. */
export function placeCounts(holders: readonly SampleHolder[]): Map<string, number> {
  const n = new Map<string, number>();
  for (const h of holders) for (const id of h.ids) n.set(id, (n.get(id) ?? 0) + 1);
  return n;
}
