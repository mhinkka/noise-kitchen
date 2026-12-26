// The lists of saved things: moved out of localStorage, written behind, and never lost when either place fails.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { SavedLists } from '../../src/ui/savedLists';
import { subscribeSaved } from '../../src/ui/savedChanges';

const SONGS = 'modsynth.songs.v1', SUBS = 'modsynth.subs.v1', MARK = 'modsynth.listsmoved.v1';
let texts: Map<string, string>, full: boolean, lost: boolean[];
const storage = {
  getItem: (k: string) => texts.get(k) ?? null, removeItem: (k: string) => void texts.delete(k),
  setItem: (k: string, v: string) => { if (full) throw new Error('full'); texts.set(k, v); },
} as unknown as Storage;
/** A database in memory, whose reading and writing can be made to fail. */
class Database {
  readonly values = new Map<string, unknown>();
  reads = true; writes = true;
  async all() { if (!this.reads) throw new Error('none'); return new Map(this.values); }
  async get(k: string) { return this.values.get(k); }
  async put(k: string, v: unknown) { if (!this.writes) throw new Error('full'); this.values.set(k, v); }
  async forget(ks: readonly string[]) { if (!this.writes) throw new Error('full'); ks.forEach(k => this.values.delete(k)); }
}
let db: Database;
const list = (...names: string[]) => JSON.stringify(names.map(name => ({ name, saved: '2026' })));
const names = (text: string | null) => (JSON.parse(text ?? '[]') as { name: string }[]).map(x => x.name);
const opened = async (channel?: ConstructorParameters<typeof SavedLists>[2]) => {
  const l = new SavedLists(db, () => storage, channel, x => lost.push(x));
  await l.open();
  await l.settled();
  return l;
};
beforeEach(() => { texts = new Map(); full = false; lost = []; db = new Database(); });

describe('SavedLists', () => {
  it('moves what localStorage has, once, and has it at the next start', async () => {
    texts.set(SONGS, list('A'));
    const l = await opened();
    expect([l.getItem(SONGS), l.getItem(SUBS), texts.has(SONGS)]).toEqual([list('A'), null, false]);
    l.setItem(SONGS, list('B', 'A'));
    expect(l.getItem(SONGS)).toBe(list('B', 'A'));
    await l.settled();
    expect([(await opened()).getItem(SONGS), texts.has(SONGS)]).toEqual([list('B', 'A'), false]);
  });

  it('leaves localStorage alone when IndexedDB does not take the list, or gives back another', async () => {
    texts.set(SONGS, list('A'));
    db.writes = false;
    const l = await opened();
    expect([names(l.getItem(SONGS)), names(texts.get(SONGS)!), lost]).toEqual([['A'], ['A'], []]);
    db.writes = true;
    db.get = async () => ({ text: '[]' });
    await opened();
    expect(names(texts.get(SONGS)!)).toEqual(['A']);
  });

  it('adds what an older version of the app saved since', async () => {
    texts.set(SONGS, list('A'));
    await opened();
    texts.set(SONGS, list('Later'));
    expect(names((await opened()).getItem(SONGS))).toEqual(['Later', 'A']);
    expect(texts.has(SONGS)).toBe(false);
  });

  it('puts a change it cannot write in localStorage, tells if that is full too, and does not go back to the older list', async () => {
    const l = await opened();
    l.setItem(SONGS, list('A'));
    await l.settled();
    db.writes = false;
    l.setItem(SONGS, list('B', 'A'));
    await l.settled();
    await l.refresh();
    expect([names(l.getItem(SONGS)), names(texts.get(SONGS)!), lost]).toEqual([['B', 'A'], ['B', 'A'], []]);
    full = true;
    l.setItem(SONGS, list('C', 'B', 'A'));
    await l.settled();
    await l.refresh();
    expect([names(l.getItem(SONGS)), lost]).toEqual([['C', 'B', 'A'], [true]]);
    full = false; db.writes = true;
    l.setItem(SONGS, list('D'));
    await l.settled();
    expect([lost, texts.has(SONGS), names((await opened()).getItem(SONGS))]).toEqual([[true, false], false, ['D']]);
  });

  it('leaves what is still to be written in localStorage as the page goes', async () => {
    const l = await opened();
    l.setItem(SONGS, list('A'));
    l.leave();
    expect(names(texts.get(SONGS)!)).toEqual(['A']);
  });

  it('works in localStorage without IndexedDB, and says when lists are there that cannot be read', async () => {
    db.reads = false;
    const l = await opened();
    l.setItem(SONGS, list('A'));
    expect([l.unread, l.has(SONGS), l.texts(), names(texts.get(SONGS)!)]).toEqual([false, false, {}, ['A']]);
    full = true;
    expect(() => l.setItem(SONGS, '[]')).toThrow();
    full = false;
    db.reads = true;
    await opened();
    expect(texts.has(MARK)).toBe(true);
    db.reads = false;
    expect((await opened()).unread).toBe(true);
  });

  it('goes on without an IndexedDB that never answers', async () => {
    vi.useFakeTimers();
    try {
      db.all = () => new Promise(() => {});
      const l = new SavedLists(db, () => storage), done = l.open();
      await vi.advanceTimersByTimeAsync(5000);
      await done;
      expect(l.has(SONGS)).toBe(false);
    } finally { vi.useRealTimers(); }
  });

  it('shows what another tab saved, and tells the panels', async () => {
    type Heard = { postMessage(k: unknown): void; onmessage: ((e: MessageEvent) => unknown) | null };
    const a: Heard = { onmessage: null, postMessage: k => void b.onmessage?.({ data: k } as MessageEvent) }, b: Heard = { onmessage: null, postMessage: k => void a.onmessage?.({ data: k } as MessageEvent) };
    const one = await opened(a), two = await opened(b);
    let told = 0;
    const stop = subscribeSaved(() => { told++; });
    one.setItem(SONGS, list('A'));
    await one.settled();
    await vi.waitFor(() => expect(names(two.getItem(SONGS))).toEqual(['A']));
    stop();
    expect(told).toBe(1);
  });

  it('replaces all lists for a backup, or none when there is no room', async () => {
    const l = await opened();
    l.setItem(SONGS, list('A')); l.setItem(SUBS, list('S'));
    await l.replace({ [SONGS]: list('B') });
    expect([l.texts(), db.values.has(SUBS)]).toEqual([{ [SONGS]: list('B') }, false]);
    db.writes = false;
    await expect(l.replace({})).rejects.toThrow();
    expect(names(l.getItem(SONGS))).toEqual(['B']);
  });
});
