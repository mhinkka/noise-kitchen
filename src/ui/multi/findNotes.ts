// Finds the notes of all samples of a MULTI, and tunes them: Root and Fine of each are set to the note its sound has. Those without a clear note, as drums
// are, stay as they are and are named.
import { sampleName } from '../../audio/samples';
import { soundAnalysis } from '../../audio/soundAnalysis';
import { changeZone, tunedTo, type Multi } from '../../core/multi';
import type { LoadedZones } from './loadZones';

/** The most samples named in what is said. */
const NAMED = 3;

/** Listens to them all, and gives what to do with the instrument and what to say. */
export async function findNotes(ctx: BaseAudioContext, multi: Multi): Promise<LoadedZones> {
  const ids = [...new Set(multi.zones.map(z => z.sample))], notes = new Map<string, number>();
  for (const id of ids) {
    const pitch = (await soundAnalysis.sample(ctx, id).catch(() => null))?.facts.pitch;
    if (pitch?.sure) notes.set(id, pitch.note);
  }
  const left = ids.filter(id => !notes.has(id)).map(id => `“${sampleName(id) ?? 'a missing sample'}”`);
  const stay = left.length ? ` No clear note in ${left.slice(0, NAMED).join(', ')}${left.length > NAMED ? ` and ${left.length - NAMED} more` : ''}, left as ${left.length === 1 ? 'it was' : 'they were'}.` : '';
  if (!notes.size) return { says: `No clear note was found.${stay}` };
  return {
    label: 'Tuned the samples of MULTI to their notes',
    // The samples may have been changed meanwhile: each is known by its id
    fn: m => m.zones.reduce((x, z, i) => { const n = notes.get(z.sample); return n === undefined ? x : changeZone(x, i, tunedTo(n)); }, m),
    says: `Set Root and Fine of ${notes.size === 1 ? 'one sample' : `${notes.size} samples`}.${stay}`,
  };
}
