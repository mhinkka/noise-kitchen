// Keeps the recordings of frozen tracks in this browser, so that a reload need not make them again. They can always be made anew, so the
// least lately used go when there are many, and backups leave them out.
import type { SoundPiece } from '../core/freeze';
import type { KeptValues } from './keptValues';

/** A recording as it is kept. */
export interface KeptSound { rate: number; pieces: SoundPiece[] }

/** The most sound kept, in bytes. */
const MOST = 1_000_000_000;
/** The name the list of what is kept is under, beside the recordings themselves. */
const LIST = 'list';

type Listed = { key: string; bytes: number }[];

/** The recordings kept, by key. It never fails: a browser that keeps nothing has none. */
export class FrozenStore {
  constructor(private readonly kept: Pick<KeptValues, 'get' | 'put' | 'forget' | 'names'>, private readonly most = MOST) {}

  /** A recording kept before, or null. */
  async get(key: string): Promise<KeptSound | null> {
    try {
      await this.last; // it may be about to be forgotten
      const x = await this.kept.get(key) as KeptSound | undefined;
      if (!x || !Array.isArray(x.pieces)) return null;
      void this.list(l => [...l.filter(e => e.key !== key), ...l.filter(e => e.key === key)]);
      return x;
    } catch { return null; }
  }

  /** Keeps a recording, and lets go of those used longest ago where there is too much. */
  async put(key: string, sound: KeptSound) {
    const bytes = sound.pieces.reduce((n, p) => n + p.channels.reduce((m, c) => m + c.byteLength, 0), 0);
    if (bytes > this.most) return;
    await this.list(l => [...l.filter(e => e.key !== key), { key, bytes }], () => this.kept.put(key, sound));
  }

  /** Forgets some recordings. */
  forget(keys: readonly string[]) { return this.list(l => l.filter(e => !keys.includes(e.key))); }

  private last: Promise<void> = Promise.resolve();

  /** Changes the list, one change after another, and forgets what is no longer on it. */
  private list(change: (l: Listed) => Listed, first?: () => Promise<void>): Promise<void> {
    return (this.last = this.last.then(async () => {
      const had = await this.kept.get(LIST), now = change(Array.isArray(had) ? had as Listed : []);
      let room = this.most;
      const stay = now.reverse().filter(e => (room -= e.bytes) >= 0).reverse(), keys = new Set([LIST, ...stay.map(e => e.key)]);
      const gone = (await this.kept.names()).filter(n => !keys.has(n));
      if (gone.length) await this.kept.forget(gone);
      await first?.();
      await this.kept.put(LIST, stay);
    }).catch(() => { /* no room, or nothing is kept here */ }));
  }
}
