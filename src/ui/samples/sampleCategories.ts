// The categories of samples. A sample carries its own (audio/samples.ts), so those that came with a file are here too; the list of your own in
// localStorage is for those no sample is in yet.
import { listSamples } from '../../audio/samples';
import { sameCategory, sampleCategories as rules } from '../../core/categories';
import { OwnCategories, type PickableCategories } from '../categoryStore';

class SampleCategories extends OwnCategories implements PickableCategories {
  readonly noun = 'sample';

  constructor() { super('modsynth.samplecategories.v1', rules); }

  /** Your own categories by name: those listed and those samples are in. */
  own(): string[] {
    const out = super.own();
    for (const { category: c } of listSamples()) if (c && !out.some(o => sameCategory(o, c))) out.push(c);
    return this.rules.order(out);
  }

  /** The ids of the samples in a category. */
  idsIn(name: string) { return listSamples().filter(s => s.category && sameCategory(s.category, name)).map(s => s.id); }

  count(name: string) { return this.idsIn(name).length; }

  /** Takes one name off the list and puts another on it, either of which may be missing. False if the browser would not store it. */
  swap(gone?: string, come?: string): boolean {
    const list = super.own().filter(c => ![gone, come].some(x => x !== undefined && sameCategory(x, c)));
    return this.write(come === undefined ? list : [...list, come]);
  }
}

/** Samples' categories. */
export const sampleCategories = new SampleCategories();
