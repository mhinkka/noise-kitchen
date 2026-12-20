// The samples a person loaded that instruments use: which they are, and putting them inside a file.
import { sampleIds } from '../core/subpatch';
import type { Patch } from '../core/types';
import { exportSamples, isBuiltin, type EmbeddedSamples } from '../audio/samples';

/** The ids of the loaded samples these instruments use, inside sub-patches too. The app's own samples are left out. */
export const loadedSamples = (patches: readonly Patch[]) =>
  [...new Set(patches.flatMap(sampleIds))].filter(id => !isBuiltin(id));

/** The `samples` field of a file holding these instruments: nothing when they use no loaded samples. */
export async function embedSamples(patches: readonly Patch[]): Promise<{ samples?: EmbeddedSamples }> {
  const ids = loadedSamples(patches);
  return ids.length ? { samples: await exportSamples(ids) } : {};
}
