// Keeps the samples of a tracker module in the browser, in a category of the song's name, when it is opened from its dialog. Those that are here
// already, from the same file or another that has them too, are used again.
import { addSample, listSamples, loadedSample, storedSample } from '../../audio/samples';
import { MAX_CATEGORY, sameCategory, sampleCategories as rules } from '../../core/categories';
import { ROOT, type TrackerModule } from '../../core/tracker/module';
import { writeWav } from '../../core/wavFile';

/** The samples kept: their ids by their number in the module, how many are new, and whether the browser stored all of those. */
export interface KeptSamples { ids: Map<number, string>; added: number; saved: boolean }

const sameBytes = (a: ArrayBuffer, b: ArrayBuffer) => {
  if (a.byteLength !== b.byteLength) return false;
  const x = new Uint8Array(a), y = new Uint8Array(b);
  return x.every((v, i) => v === y[i]);
};

/** A category's name that no other samples have: the song's, or “Song 2”. ours: those where samples of this very module are already. */
function freeCategory(song: string, ours: readonly string[]): string | undefined {
  const base = rules.tidy(song);
  if (!base) return undefined;
  const taken = [...rules.builtin, ...listSamples().flatMap(s => s.category ?? [])];
  for (let n = 1; ; n++) {
    const end = n > 1 ? ` ${n}` : '', name = base.slice(0, MAX_CATEGORY - end.length).trim() + end;
    if (ours.some(c => sameCategory(c, name)) || !taken.some(c => sameCategory(c, name))) return name;
  }
}

/** Keeps the samples with these numbers. song: its name, for their category. Throws if one cannot be kept at all. */
export async function keepSamples(ctx: BaseAudioContext, m: TrackerModule, numbers: Iterable<number>, song: string): Promise<KeptSamples> {
  await loadedSample(''); // once those in the browser are read
  const wanted = [...new Set(numbers)].map(n => { const s = m.samples[n]; return { n, name: s.name.trim() || `Sample ${n + 1}`, bytes: writeWav([s.data], s.rate, { loop: s.loop, root: s.root ?? ROOT }) }; });
  const here = listSamples().filter(s => !s.builtin), ids = new Map<number, string>(), ours: string[] = [];
  for (const w of wanted) {
    const same = here.find(s => s.size === w.bytes.byteLength && sameBytes(storedSample(s.id)!.bytes, w.bytes));
    if (!same) continue;
    ids.set(w.n, same.id);
    if (same.category) ours.push(same.category);
  }
  const fresh = wanted.filter(w => !ids.has(w.n)), category = freeCategory(song, ours);
  let saved = true;
  for (const w of fresh) {
    // Two of a module may be the same; its ending goes, as those of file names do
    const twin = wanted.find(o => o !== w && ids.has(o.n) && sameBytes(o.bytes, w.bytes));
    if (twin) { ids.set(w.n, ids.get(twin.n)!); continue; }
    const kept = await addSample(ctx, `${w.name}.wav`, w.bytes, { category });
    ids.set(w.n, kept.id);
    saved &&= kept.saved;
  }
  return { ids, added: fresh.length, saved };
}
