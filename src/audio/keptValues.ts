// Named values kept in this browser's IndexedDB, which has room for what localStorage has not: samples (samples.ts) and the files attached
// for the assistant (ui/ai/attachmentStore.ts). Each kind has a database of its own, so that a new kind never has to change one in use.

/** One store of values by name. Every call rejects where the browser has no such storage, as in some private windows. */
export class KeptValues {
  constructor(private readonly database: string, private readonly store: string) {}

  /** Everything kept, by name. */
  all(): Promise<Map<string, unknown>> { return this.#every(); }

  /** What is kept under names from one up to, but not with, another. */
  within(from: string, to: string): Promise<Map<string, unknown>> { return this.#every(() => IDBKeyRange.bound(from, to, false, true)); }

  async #every(range?: () => IDBKeyRange): Promise<Map<string, unknown>> {
    const db = await this.#open(), out = new Map<string, unknown>();
    try {
      await new Promise<void>((res, rej) => {
        const cur = db.transaction(this.store, 'readonly').objectStore(this.store).openCursor(range?.());
        cur.onsuccess = () => {
          const c = cur.result;
          if (!c) return res();
          out.set(String(c.key), c.value);
          c.continue();
        };
        cur.onerror = () => rej(cur.error);
      });
    } finally { db.close(); }
    return out;
  }

  /** One value by its name, or undefined. */
  get(name: string): Promise<unknown> { return this.#read(s => s.get(name)); }

  /** The names of everything kept, without reading it. */
  async names(): Promise<string[]> { return (await this.#read(s => s.getAllKeys())).map(String); }

  /** Keeps a value under a name, in place of any there. */
  put(name: string, value: unknown) { return this.#write(s => s.put(value, name)); }

  /** Puts a value in place of the one under a name; does nothing if there is none any more, as when another tab forgot it. */
  replace(name: string, value: unknown) {
    return this.#write(s => {
      const found = s.getKey(name);
      found.onsuccess = () => { if (found.result !== undefined) s.put(value, name); };
    });
  }

  /** Forgets some values. */
  forget(names: readonly string[]) { return this.#write(s => names.forEach(n => s.delete(n))); }

  /** Keeps some values and forgets others, all of it or nothing. */
  change(keep: ReadonlyMap<string, unknown>, forget: readonly string[]) {
    return this.#write(s => { forget.forEach(n => s.delete(n)); keep.forEach((v, n) => s.put(v, n)); });
  }

  /** Forgets everything. */
  clear() { return this.#write(s => s.clear()); }

  async #read<T>(ask: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
    const db = await this.#open();
    try {
      return await new Promise<T>((res, rej) => {
        const r = ask(db.transaction(this.store, 'readonly').objectStore(this.store));
        r.onsuccess = () => res(r.result);
        r.onerror = () => rej(r.error);
      });
    } finally { db.close(); }
  }

  async #write(fn: (s: IDBObjectStore) => void) {
    const db = await this.#open();
    try {
      await new Promise<void>((res, rej) => {
        const tx = db.transaction(this.store, 'readwrite');
        fn(tx.objectStore(this.store));
        tx.oncomplete = () => res();
        tx.onerror = tx.onabort = () => rej(tx.error);
      });
    } finally { db.close(); }
  }

  #open(): Promise<IDBDatabase> {
    return new Promise((res, rej) => {
      const r = indexedDB.open(this.database, 1);
      r.onupgradeneeded = () => r.result.createObjectStore(this.store);
      r.onsuccess = () => res(r.result);
      r.onerror = () => rej(r.error);
    });
  }
}
