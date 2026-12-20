// A list of named things kept in this browser, such as the saved instruments and the saved songs.

import { savedChanged } from './savedChanges';

/** One saved thing: its name, when it was saved (an ISO date), and the thing itself. */
export interface SavedItem<T> { name: string; saved: string; value: T }

/** Keeps named things of one kind in localStorage, newest first. Names differ by more than upper and lower case. */
export class SavedStore<T> {
  /**
   * key: the storage key. field: what each thing is called in the stored data. check: the thing read back,
   * repaired, or null if it is not usable.
   */
  constructor(private readonly key: string, private readonly field: string, private readonly check: (x: unknown) => T | null) {}

  /** Everything saved, skipping what is damaged. */
  read(): SavedItem<T>[] {
    try {
      const raw: unknown = JSON.parse(localStorage.getItem(this.key) || '[]');
      if (!Array.isArray(raw)) return [];
      return raw.flatMap((x: Record<string, unknown> | null) => {
        const value = this.check(x?.[this.field]);
        return value && typeof x?.name === 'string' ? [{ name: x.name, saved: String(x.saved ?? ''), value }] : [];
      });
    } catch { return []; }
  }

  /** Saves a thing, replacing one of the same name; false if the browser would not store it. */
  save(name: string, value: T): boolean {
    const n = name.trim().slice(0, 60);
    return this.write([{ name: n, saved: new Date().toISOString(), value }, ...this.read().filter(x => !sameName(x.name, n))]);
  }

  /** Forgets the thing of this name. */
  remove(name: string): boolean { return this.write(this.read().filter(x => x.name !== name)); }

  /** Changes everything saved with fn; false if the browser would not store it. */
  update(fn: (x: T) => T): boolean { return this.write(this.read().map(x => ({ ...x, value: fn(x.value) }))); }

  private write(items: SavedItem<T>[]) {
    const raw = items.map(({ value, ...x }) => ({ ...x, [this.field]: value }));
    try { localStorage.setItem(this.key, JSON.stringify(raw)); } catch { return false; }
    savedChanged();
    return true;
  }
}

/** Whether two names count as the same. */
export const sameName = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();
