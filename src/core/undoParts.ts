// The undo history as it is stored: every step holds a whole song, but songs share what did not change between them (core/shared.ts), and so
// must what is stored. So a song is taken apart into its tracks, and those into their instrument and clips, each kept once under an id of its
// own, however many steps have it. A change then writes only what it made anew. ui/undoLog.ts stores them. See decision 185.
import type { Song } from './song';

/** What a song is taken apart into. */
type Kind = 'song' | 'track' | 'whole';
/** The fields of each kind that are parts of their own: one, or a list of them. */
const PLACES: Record<Kind, Record<string, { kind: Kind; list?: true }>> = {
  song: { tracks: { kind: 'track', list: true }, lyrics: { kind: 'whole' }, lyricSets: { kind: 'whole' } },
  track: { instrument: { kind: 'whole' }, clips: { kind: 'whole', list: true } },
  whole: {},
};

/** What to change in the store: parts that are new, by id, and ids of those that nothing holds any more. songs: the id of each song given. */
export interface PartChanges { songs: string[]; fresh: Map<string, unknown>; gone: string[] }

/** Takes songs apart and puts them together, and remembers what is stored already. Objects are told apart by being the same object. */
export class UndoParts {
  #ids = new WeakMap<object, string>();
  /** The parts within each part stored. */
  readonly #within = new Map<string, readonly string[]>();
  #next = 1;

  /** Works out what to change so that these songs are what is stored. Count on it only if the change is then made; else call forget(). */
  store(songs: readonly Song[]): PartChanges {
    const fresh = new Map<string, unknown>(), used = new Set<string>();
    const ids = songs.map(s => this.#store(s, 'song', fresh));
    const use = (id: string) => { if (used.has(id)) return; used.add(id); this.#within.get(id)!.forEach(use); };
    ids.forEach(use);
    const gone = [...this.#within.keys()].filter(id => !used.has(id));
    for (const id of gone) this.#within.delete(id);
    return { songs: ids, fresh, gone };
  }

  /** Puts songs together again from what was stored, shared as they were. Throws if a part is missing. */
  load(songs: readonly string[], parts: ReadonlyMap<string, unknown>): Song[] {
    this.forget();
    const made = new Map<string, object>();
    for (const id of parts.keys()) this.#next = Math.max(this.#next, (Number(id) || 0) + 1);
    return songs.map(id => this.#load(id, 'song', parts, made) as Song);
  }

  /** Takes nothing as stored any more. */
  forget() { this.#ids = new WeakMap(); this.#within.clear(); }

  #store(x: object, kind: Kind, fresh: Map<string, unknown>): string {
    const known = this.#ids.get(x);
    if (known && this.#within.has(known)) return known;
    const id = String(this.#next++), within: string[] = [], out: Record<string, unknown> = { ...x };
    const part = (y: object, k: Kind) => { const p = this.#store(y, k, fresh); within.push(p); return p; };
    for (const [key, { kind: k, list }] of Object.entries(PLACES[kind])) {
      const y = out[key];
      if (y) out[key] = list ? (y as object[]).map(z => part(z, k)) : part(y, k);
    }
    fresh.set(id, Array.isArray(x) ? x : out);
    this.#ids.set(x, id);
    this.#within.set(id, within);
    return id;
  }

  #load(id: string, kind: Kind, parts: ReadonlyMap<string, unknown>, made: Map<string, object>): object {
    const there = made.get(id);
    if (there) return there;
    const kept = parts.get(id), within: string[] = [];
    if (!kept || typeof kept !== 'object') throw new Error(`The part ${id} of the undo history is missing.`);
    const part = (p: unknown, k: Kind) => { within.push(String(p)); return this.#load(String(p), k, parts, made); };
    let out = kept;
    for (const [key, { kind: k, list }] of Object.entries(PLACES[kind])) {
      const y = (out as Record<string, unknown>)[key];
      if (y) out = { ...out, [key]: list ? (y as unknown[]).map(z => part(z, k)) : part(y, k) };
    }
    made.set(id, out);
    this.#ids.set(out, id);
    this.#within.set(id, within);
    return out;
  }
}
