// A list of named things kept in this browser, such as the saved instruments and the saved songs.

import { isSameName as sameName } from '../core/origin';
import type { PutBack, SavedItem, Shelf } from '../core/savings';
import { savedChanged } from './savedChanges';
import { savedLists } from './savedLists';

/** The longest name of a saved thing. */
export const MAX_SAVED_NAME = 60;

/** Keeps named things of one kind in this browser (savedLists.ts), newest first. Names differ by more than upper and lower case. */
export class SavedStore<T> implements Shelf<T> {
  /**
   * key: the storage key. field: what each thing is called in the stored data. check: the thing read back,
   * repaired, or null if it is not usable.
   */
  constructor(private readonly key: string, private readonly field: string, private readonly check: (x: unknown) => T | null) {}

  /** Everything saved, skipping what is damaged. */
  read(): SavedItem<T>[] {
    try {
      const raw: unknown = JSON.parse(savedLists.getItem(this.key) || '[]');
      if (!Array.isArray(raw)) return [];
      return raw.flatMap((x: Record<string, unknown> | null) => {
        const value = this.check(x?.[this.field]);
        return value && typeof x?.name === 'string' ? [{ name: x.name, saved: String(x.saved ?? ''), value }] : [];
      });
    } catch { return []; }
  }

  /** What is stored, as text: the same for as long as nothing changes, for keeping what was worked out from it. */
  get text(): string { return savedLists.getItem(this.key) || ''; }

  /** What is saved under this name, if anything. */
  find(name: string): SavedItem<T> | undefined {
    const n = name.trim();
    return n ? this.read().find(x => sameName(x.name, n)) : undefined;
  }

  /** Saves a thing, replacing one of the same name; false if the browser would not store it. */
  save(name: string, value: T): boolean {
    const n = name.trim().slice(0, MAX_SAVED_NAME);
    return this.write([{ name: n, saved: new Date().toISOString(), value }, ...this.read().filter(x => !sameName(x.name, n))]);
  }

  /**
   * Saves as save does, and gives what takes the save back: the one it replaced returns to its place in the list, or the new one goes.
   * Null if the browser would not store it. See core/savings.ts.
   */
  saveUndoably(name: string, value: T): (() => boolean) | null {
    const before = this.read(), n = name.trim().slice(0, MAX_SAVED_NAME), i = before.findIndex(x => sameName(x.name, n));
    if (!this.save(name, value)) return null;
    return () => {
      const now = this.read().filter(x => !sameName(x.name, n));
      return this.write(i < 0 ? now : [...now.slice(0, i), before[i], ...now.slice(i)]);
    };
  }

  /** Forgets the thing of this name; see Removable. What is given puts it back in its place in the list. */
  takeOut(name: string): PutBack | null {
    const items = this.read(), i = items.findIndex(x => x.name === name);
    if (i < 0 || !this.write(items.filter((_, k) => k !== i))) return null;
    return () => {
      const now = this.read(), free = freeName(name, now.map(x => x.name), MAX_SAVED_NAME);
      return this.write([...now.slice(0, i), { ...items[i], name: free }, ...now.slice(i)]) ? free : null;
    };
  }

  /** Gives a thing another name, in its place in the list, and with fn changes what it holds; false if that name is empty or taken, or the browser would not store it. */
  rename(name: string, to: string, fn?: (x: T) => T): boolean {
    const n = to.trim().slice(0, MAX_SAVED_NAME), items = this.read();
    if (!n || !items.some(x => x.name === name) || items.some(x => x.name !== name && sameName(x.name, n))) return false;
    return this.write(items.map(x => (x.name === name ? { ...x, name: n, ...(fn ? { value: fn(x.value) } : {}) } : x)));
  }

  /** Changes everything saved with fn; false if the browser would not store it. */
  update(fn: (x: T) => T): boolean { return this.write(this.read().map(x => ({ ...x, value: fn(x.value) }))); }

  private write(items: SavedItem<T>[]) {
    const raw = items.map(({ value, ...x }) => ({ ...x, [this.field]: value }));
    try { savedLists.setItem(this.key, JSON.stringify(raw)); } catch { return false; }
    savedChanged();
    return true;
  }
}

/** Whether two names count as the same. */
export { isSameName as sameName } from '../core/origin';

/** The name, or if one of those taken is the same, the name with the first free number after it: "Pad (2)". max: the most characters; ending: what always stands after the name. */
export function freeName(name: string, taken: readonly string[], max: number, ending = ''): string {
  const ended = (tail: string) => name.slice(0, max - tail.length) + tail;
  let free = ended(ending);
  for (let n = 2; taken.some(t => sameName(t, free)); n++) free = ended(`${ending} (${n})`);
  return free;
}
