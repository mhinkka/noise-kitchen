// Loads audio files into MULTI: each becomes a sample of this browser and a zone, at the note and with the loop that its file or name tells.
import { addSample, sampleName, storedSample } from '../../audio/samples';
import { addZone, changeZone, MAX_ZONES, noteInName, type Multi } from '../../core/multi';
import { readWav } from '../../core/wavFile';

/** The note and the loop to begin with for a stored sample. A note in its name counts first: many programs write C4 into every file. */
export function zoneFacts(id: string) {
  const bytes = storedSample(id)?.bytes, wav = bytes && readWav(bytes), root = noteInName(sampleName(id) ?? '') ?? wav?.root;
  return { sample: id, ...(root === undefined ? {} : { root }), ...(wav?.loop ? { loop: wav.loop } : {}) };
}

/** What came of loading: what to do with the instrument, named by label, and what to tell the user. */
export interface LoadedZones { fn?(m: Multi): Multi; label?: string; says: string }

const orderly = new Intl.Collator(undefined, { numeric: true });

/** Loads files. at: the zone whose sample the first is to take the place of; others are added. */
export async function loadZones(ctx: BaseAudioContext, files: readonly File[], at?: number): Promise<LoadedZones> {
  const ids: string[] = [], bad: string[] = [];
  let unsaved = false;
  for (const f of [...files].sort((a, b) => orderly.compare(a.name, b.name)).slice(0, at === undefined ? MAX_ZONES : 1)) {
    try {
      const r = await addSample(ctx, f.name, await f.arrayBuffer());
      ids.push(r.id);
      unsaved ||= !r.saved;
    } catch (e) { bad.push(e instanceof Error ? e.message : `${f.name} could not be loaded.`); }
  }
  if (!ids.length) return { says: bad[0] ?? 'There was no file to load.' };
  const facts = ids.map(zoneFacts), what = ids.length === 1 ? `“${sampleName(ids[0])}”` : `${ids.length} samples`;
  const left = files.length - ids.length - bad.length;
  return {
    label: `Loaded ${what} into MULTI`,
    fn: m => (at !== undefined && m.zones[at] ? changeZone(m, at, { sample: ids[0], loop: facts[0].loop, ...(facts[0].root === undefined ? {} : { root: facts[0].root }) })
      : facts.reduce((x, z) => addZone(x, z).multi, m)),
    says: [`Loaded ${what}.`, ...bad, ...(left > 0 ? [`${left} more were left out.`] : []),
      ...(unsaved ? ['This browser will not keep it after a reload. Export the instrument to keep it.'] : [])].join(' '),
  };
}
