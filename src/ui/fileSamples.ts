// The samples a person loaded that instruments use, and the recordings of a song's audio clips: which they are, and putting them inside a file.
import { songTakes } from '../core/audioClips';
import type { Song } from '../core/song';
import { sampleIds } from '../core/subpatch';
import type { Patch } from '../core/types';
import { exportSamples, isBuiltin, type EmbeddedSamples } from '../audio/samples';

/** The ids of the loaded samples these instruments use, inside sub-patches too. The app's own samples are left out. */
export const loadedSamples = (patches: readonly Patch[]) =>
  [...new Set(patches.flatMap(sampleIds))].filter(id => !isBuiltin(id));

/** The `samples` field of a file holding these instruments: nothing when they use no loaded samples. */
export async function embedSamples(patches: readonly Patch[], more: readonly string[] = []): Promise<{ samples?: EmbeddedSamples }> {
  const ids = [...new Set([...loadedSamples(patches), ...more.filter(id => !isBuiltin(id))])];
  return ids.length ? { samples: await exportSamples(ids) } : {};
}

/** The recordings of a song's audio clips that are not the app's own samples, which every browser has. */
export const loadedTakes = (s: Song) => songTakes(s).filter(id => !isBuiltin(id));

/** The `samples` field of a song's file: the loaded samples of its instruments, and the recordings of its audio clips. */
export const embedSongSamples = (s: Song) => embedSamples(s.tracks.map(t => t.instrument), songTakes(s));
