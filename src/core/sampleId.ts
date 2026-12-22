// The ids of samples: what clips and SAMPLER name a sample by. An id never changes and says nothing of the sample, so that its name and category
// can be changed freely. Loaded ones are "smp-" and a GUID; those from before that have eight characters after it, and stay as they are.

/** Whether a text is the id of a loaded sample, of either kind. */
export const isLoadedId = (id: string) => /^smp-[\w-]+$/.test(id);

/** A GUID, also where the page is not served safely (http), in which browsers have no randomUUID. */
function guid(): string {
  if (typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  const b = crypto.getRandomValues(new Uint8Array(16));
  b[6] = (b[6] & 15) | 64; // version 4
  b[8] = (b[8] & 63) | 128;
  const hex = [...b].map(x => x.toString(16).padStart(2, '0')).join('');
  return [hex.slice(0, 8), hex.slice(8, 12), hex.slice(12, 16), hex.slice(16, 20), hex.slice(20)].join('-');
}

/** An id for a new sample. */
export const newSampleId = () => `smp-${guid()}`;
