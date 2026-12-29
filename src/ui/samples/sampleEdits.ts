// What the samples window and Sample properties change: names, categories, and deleting. Each is a step of the undo history, done outside the song (a Deed, as in
// ui/deletions.ts), so Undo brings back a deleted sample with its id, and all that used it plays again.
import { setSamples, storedSample, type StoredSample } from '../../audio/samples';
import { tidySampleName } from '../../core/sampleList';
import type { Deed } from '../useHistory';
import { sampleCategories } from './sampleCategories';

/** What is told when `failed` is called. */
export const NOT_STORED = 'This browser would not store the change, so it lasts only until the page is closed.';

type States = ReadonlyMap<string, StoredSample | null>;

/** A category taken off the list, and one put on it. */
interface Swap { gone?: string; come?: string }

/** One change (Command): the samples as they were and as they are after it (Memento), and what it does to the list of categories. */
class SampleChange implements Deed {
  private readonly before: States;

  /** failed: called when the browser would not store it, as then it lasts only until the page is closed. */
  constructor(private readonly after: States, private readonly swap: Swap | undefined, private readonly failed: () => void) {
    this.before = new Map([...after.keys()].map(id => [id, storedSample(id) ?? null]));
  }

  undo() { return this.make(this.before, this.swap && { gone: this.swap.come, come: this.swap.gone }); }
  redo() { return this.make(this.after, this.swap); }

  private make(states: States, swap?: Swap): boolean {
    if (swap && !sampleCategories.swap(swap.gone, swap.come)) { this.failed(); return false; }
    if (states.size) void setSamples(states).then(ok => { if (!ok) this.failed(); });
    return true;
  }
}

const inQuotes = (s: string) => `“${s}”`;
const withCategory = (s: StoredSample, category?: string): StoredSample => {
  const { category: _was, ...rest } = s;
  return category ? { ...rest, category } : rest;
};

/** Changes samples. Each method gives what it did in words, or null if there was nothing to do. */
export class SampleEdits {
  /** record: puts a step in the undo history; failed: called when the browser would not store a change. */
  constructor(private readonly record: (deed: Deed, label: string) => void, private readonly failed: () => void) {}

  /** Gives a sample another name. */
  rename(id: string, name: string): string | null {
    const s = storedSample(id), n = tidySampleName(name);
    return s && n && n !== s.name ? this.change([[id, { ...s, name: n }]], `Renamed the sample ${inQuotes(s.name)} to ${inQuotes(n)}`) : null;
  }

  /** Puts samples in a category, or in none. */
  move(ids: readonly string[], category?: string): string | null {
    const moved = this.stored(ids).filter(([, s]) => s.category !== category);
    return moved.length ? this.change(moved.map(([id, s]) => [id, withCategory(s, category)]),
      `Moved ${this.named(moved)} ${category ? `to the category ${inQuotes(category)}` : 'out of any category'}`) : null;
  }

  /** Deletes samples. The app's own cannot be. */
  delete(ids: readonly string[]): string | null {
    const gone = this.stored(ids);
    return gone.length ? this.change(gone.map(([id]) => [id, null]), `Deleted ${this.named(gone)}`) : null;
  }

  /** Gives a category another name, or says why it cannot have it. */
  renameCategory(from: string, to: string): { done: string | null } | { error: string } {
    const r = sampleCategories.rules.rename(sampleCategories.own(), from, to);
    if ('error' in r) return r;
    if (r.name === from) return { done: null };
    return { done: this.change(this.inCategory(from).map(([id, s]) => [id, withCategory(s, r.name)]), `Renamed the category ${inQuotes(from)} to ${inQuotes(r.name)}`, { gone: from, come: r.name }) };
  }

  /** Deletes a category, and its samples too if so asked; else they are in none. */
  deleteCategory(name: string, samplesToo: boolean): string | null {
    const own = this.inCategory(name);
    return this.change(own.map(([id, s]) => [id, samplesToo ? null : withCategory(s)]),
      `Deleted the category ${inQuotes(name)}${samplesToo && own.length ? ` and ${this.named(own)}` : ''}`, { gone: name });
  }

  private change(after: [string, StoredSample | null][], label: string, swap?: Swap): string | null {
    const c = new SampleChange(new Map(after), swap, this.failed);
    if (!c.redo()) return null;
    this.record(c, label);
    return label;
  }

  private stored(ids: readonly string[]) { return ids.flatMap((id): [string, StoredSample][] => { const s = storedSample(id); return s ? [[id, s]] : []; }); }
  private inCategory(name: string) { return this.stored(sampleCategories.idsIn(name)); }
  private named(some: readonly [string, StoredSample][]) { return some.length === 1 ? `the sample ${inQuotes(some[0][1].name)}` : `${some.length} samples`; }
}
