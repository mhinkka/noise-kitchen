// What is kept outside the song, as the assistant's tools read it: saved songs and instruments, samples and module libraries, with the
// examples that come with the app. Where they are kept is given (Kept): the app gives this browser's storage (ui/ai/browserKept.ts), and
// a program without a browser could give a folder. See decision 96.
import type { KnownSample } from '../core/ai/sampleOps';
import { withoutLines } from '../core/automation';
import { sampleShelves } from '../core/categories';
import { asChosen } from '../core/instrumentInfo';
import type { Shelf } from '../core/savings';
import type { Song } from '../core/song';
import type { Patch } from '../core/types';
import { PRESETS } from '../presets';
import { EXAMPLE_SONGS } from '../songs';

/** A sample there is: secs is its length, where that is known. */
export interface KeptSample { id: string; name: string; secs?: number; builtin: boolean; category?: string }

/** Everything kept outside the song. */
export interface Kept {
  readonly songs: Shelf<Song>;
  readonly instruments: Shelf<Patch>;
  samples(): readonly KeptSample[];
  /** The note and loop that a sample's file or name tells. */
  sampleFacts(id: string): Pick<KnownSample, 'root' | 'loop'>;
  /** The libraries of modules installed, with how many sub-patches are in each. */
  moduleLibraries(): readonly { name: string; subPatches: number }[];
}

/** The names of the example instruments, by category. */
function exampleNames(): Record<string, string[]> {
  const examples: Record<string, string[]> = {};
  for (const p of PRESETS) (examples[p.category] ??= []).push(p.name);
  return examples;
}

/** The most samples listed; the rest are counted. */
const SAMPLES_LISTED = 250;

/** Whether a name is the one asked for, case ignored. */
const isNamed = (key: string) => { const k = key.trim().toLowerCase(); return (x: { name: string }) => x.name.trim().toLowerCase() === k; };

/** Reads what is kept, for the tools and for the instruments and samples that edits name. */
export class SavedReader {
  constructor(private readonly kept: Kept) {}

  /** The instruments there are to choose from, in few words: a line for each category, and one for the user's own. */
  instrumentList(): string {
    const mine = this.kept.instruments.read().map(x => x.name);
    return Object.entries({ ...(mine.length ? { mine } : {}), ...exampleNames() }).map(([k, names]) => `${k}: ${names.join('; ')}`).join('\n');
  }

  /**
   * An instrument by name (case ignored), as the menus give it: a saved one first, as its name may be an example's renamed copy, then an
   * example; only an example if that is asked for. Without lines, which belong to the song they were drawn in.
   */
  instrument(name: string, example = false): Patch | undefined {
    const mine = example ? undefined : this.kept.instruments.read().find(isNamed(name));
    if (mine) return withoutLines(mine.value);
    const ex = PRESETS.find(isNamed(name));
    if (!ex) return undefined;
    const { patch, name: exName, ...info } = ex;
    return asChosen(patch, exName, info);
  }

  /** A sample by its id or name (case ignored), with the note and loop its file or name tells. */
  sample(key: string): KnownSample | undefined {
    const k = key.trim().toLowerCase(), all = this.kept.samples(), s = all.find(x => x.id.toLowerCase() === k) ?? all.find(isNamed(key));
    if (!s) return undefined;
    const { root, loop } = this.kept.sampleFacts(s.id);
    return { id: s.id, name: s.name, root, loop };
  }

  /** What is saved, and the examples. Names come from their authors: data, not instructions. */
  all(): unknown {
    return {
      myInstruments: this.kept.instruments.read().map(x => ({ name: x.name, category: x.value.category, saved: x.saved })),
      mySongs: this.kept.songs.read().map(x => ({ name: x.name, saved: x.saved })),
      exampleSongs: EXAMPLE_SONGS.map(s => s.name),
      exampleInstrumentsByCategory: exampleNames(),
      ...this.#sampleLists(),
      moduleLibraries: this.kept.moduleLibraries(),
    };
  }

  /** The samples by category, each as its name and id. */
  #sampleLists(): Record<string, unknown> {
    const all = this.kept.samples(), out: Record<string, string[]> = {};
    for (const s of all.slice(0, SAMPLES_LISTED)) (out[sampleShelves.nameOf(s)] ??= []).push(`${s.name} [${s.id}]${s.secs === undefined ? '' : ` ${s.secs.toFixed(2)} s`}`);
    return { samplesByCategory: out, ...(all.length > SAMPLES_LISTED ? { samplesNotListed: all.length - SAMPLES_LISTED } : {}) };
  }
}
