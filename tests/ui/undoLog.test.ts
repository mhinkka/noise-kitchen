// The undo history over a reload, with several tabs: each a page with a sessionStorage of its own, on one database and one set of locks.
import { describe, expect, it, vi } from 'vitest';
import { mixTrack, songFromPatch, type Song } from '../../src/core/song';
import { TabClaim } from '../../src/ui/tabClaim';
import { UndoLog } from '../../src/ui/undoLog';
import { voicePatch } from '../fixtures';

/** A browser: what all its tabs share. */
class Browser {
  readonly values = new Map<string, unknown>();
  readonly held = new Map<string, Page>();
  full = false;
  readonly db = {
    names: async () => [...this.values.keys()],
    get: async (k: string) => this.values.get(k),
    within: async (from: string, to: string) => new Map([...this.values].filter(([k]) => k >= from && k < to)),
    change: async (keep: ReadonlyMap<string, unknown>, forget: readonly string[]) => {
      if (this.full && keep.size) throw new Error('full');
      forget.forEach(k => this.values.delete(k));
      keep.forEach((v, k) => this.values.set(k, structuredClone(v)));
    },
  };
}

/** A page open in a tab. session: the tab's, or a copy of another's. */
class Page {
  readonly log: UndoLog;
  constructor(readonly browser: Browser, readonly session = new Map<string, string>(), version = '1', now = Date.now()) {
    const request = async (name: string, _: unknown, work: (lock: object | null) => unknown) => {
      if (browser.held.has(name)) return work(null);
      browser.held.set(name, this);
      const done = work({});
      if (done === undefined) return browser.held.delete(name);
      return Promise.resolve(done).finally(() => browser.held.delete(name));
    };
    const tab = new TabClaim(() => ({ request }) as unknown as LockManager, () => ({ getItem: k => session.get(k) ?? null, setItem: (k, v) => void session.set(k, v) }));
    this.log = new UndoLog(browser.db, tab, version, () => now);
  }
  /** Opens a song, as read from text, and makes some changes, each a step. */
  async start(song: Song, own = false) { const s = await this.log.open(JSON.parse(JSON.stringify(song)), own); const { past, future } = s.undo.steps(s.song); return { ...s, labels: { past: past.map(x => x.label), future: future.map(x => x.label) } }; }
  close() { for (const [name, page] of this.browser.held) if (page === this) this.browser.held.delete(name); }
}
const song = songFromPatch({ ...voicePatch(), name: 'A' }), at = (vol: number) => mixTrack(song, song.tracks[0].id, { vol });
/** A page where the volume was changed twice, and written. */
async function worked(b: Browser, session?: Map<string, string>) {
  const p = new Page(b, session), { undo, song: s } = await p.start(song), one = mixTrack(s, s.tracks[0].id, { vol: 0.1 }), two = mixTrack(one, one.tracks[0].id, { vol: 0.2 });
  undo.begin(s, 'First'); undo.begin(one, 'Second');
  p.log.changed(two);
  await p.log.flush();
  return { p, undo, two };
}

describe('UndoLog', () => {
  it('has the steps after a reload, to undo and to redo', async () => {
    const b = new Browser(), { p, undo, two } = await worked(b);
    p.log.changed(undo.undo(two)!.value!);
    await p.log.flush();
    p.close();
    const again = await new Page(b, p.session).start(at(0.1), true);
    expect(again.labels).toEqual({ past: ['First'], future: ['Second'] });
    const times = (u: typeof undo) => { const { past, future } = u.kept(9); return [...past, ...future].map(x => x.at); };
    expect(times(again.undo)).toEqual(times(undo));
    expect(times(undo).every(Number.isFinite)).toBe(true);
    expect(again.undo.undo(again.song)!.value).toEqual(song);
  });

  it('writes only what changed after a reload', async () => {
    const b = new Browser(), { p } = await worked(b);
    p.close();
    const page = new Page(b, p.session), { undo, song: s } = await page.start(at(0.2), true), change = vi.spyOn(b.db, 'change');
    undo.begin(s, 'Third');
    page.log.changed(mixTrack(s, s.tracks[0].id, { vol: 0.3 }));
    await page.log.flush();
    expect(change.mock.calls.map(([keep]) => keep.size)).toEqual([3]); // the list of steps, the song and the track
  });

  it('gives a second tab nothing of a log in use, unless it is a copy of that tab, and lets neither write to the other', async () => {
    const b = new Browser(), { p } = await worked(b), other = new Page(b), copy = new Page(b, new Map(p.session));
    expect((await other.start(at(0.2))).labels.past).toEqual([]);
    const c = await copy.start(at(0.2), true);
    expect(c.labels.past).toEqual(['Second', 'First']);
    c.undo.begin(c.song, 'In the copy');
    copy.log.changed(mixTrack(c.song, c.song.tracks[0].id, { vol: 0.9 }));
    await copy.log.flush();
    expect(new Set([p, other, copy].map(x => x.session.get('modsynth.tab.v1'))).size).toBe(3);
    p.close(); copy.close();
    expect((await new Page(b, p.session).start(at(0.2), true)).labels.past).toEqual(['Second', 'First']);
    expect((await new Page(b, copy.session).start(at(0.9), true)).labels.past).toEqual(['In the copy', 'Second', 'First']);
  });

  it('goes on in a new tab where a closed one with that very song was, and in no other', async () => {
    const b = new Browser(), { p } = await worked(b);
    p.close();
    expect((await new Page(b).start(at(0.7))).labels.past).toEqual([]);
    expect((await new Page(b).start(at(0.2))).labels.past).toEqual(['Second', 'First']);
  });

  it('makes a step of changes that the page had no time to write, but never goes from one song to another', async () => {
    const b = new Browser(), { p } = await worked(b);
    p.close();
    const late = new Page(b, p.session), { labels, song: s, undo } = await late.start(at(0.5), true);
    expect([labels.past, s.tracks[0].vol, undo.undo(s)!.value!.tracks[0].vol]).toEqual([['Latest changes', 'Second', 'First'], 0.5, 0.2]);
    late.close();
    expect((await new Page(b, p.session).start(songFromPatch(voicePatch()), true)).labels.past).toEqual([]);
    expect(b.values.size).toBe(0); // the log is no use any more
  });

  it('checks the steps of another version of the app, and starts afresh with a damaged log', async () => {
    const b = new Browser(), { p } = await worked(b), name = p.session.get('modsynth.tab.v1')!;
    p.close();
    const newer = new Page(b, p.session, '2');
    expect((await newer.start(at(0.2), true)).labels.past).toEqual(['Second', 'First']);
    newer.close();
    b.values.delete([...b.values.keys()].find(k => k.startsWith(`${name}/`))!);
    expect((await new Page(b, p.session).start(at(0.2), true)).labels.past).toEqual([]);
  });

  it('lets go of the log where there is no room, and writes it whole once there is', async () => {
    const b = new Browser(), { p, two } = await worked(b), whole = b.values.size;
    b.full = true;
    p.log.changed(mixTrack(two, two.tracks[0].id, { vol: 0.4 }));
    await p.log.flush();
    expect(b.values.size).toBe(0);
    b.full = false;
    p.log.changed(two);
    await p.log.flush();
    expect(b.values.size).toBe(whole);
  });

  it('deletes logs of closed tabs that are old, and none in use', async () => {
    const b = new Browser(), { p } = await worked(b), later = new Page(b, new Map(), '1', Date.now() + 8 * 24 * 3600_000);
    await later.start(at(0.7));
    await later.log.tidy();
    expect(b.values.size).toBeGreaterThan(0);
    p.close();
    await later.log.tidy();
    expect(b.values.size).toBe(0);
  });

  it('works without locks or storage, just with no steps after a reload', async () => {
    const none = new UndoLog(new Browser().db, new TabClaim(() => undefined, () => { throw new Error('none'); }), '1');
    const { undo, song: s } = await none.open(song, false);
    undo.begin(s, 'First');
    none.changed(at(0.1));
    await none.flush();
    expect([s, undo.undo(at(0.1))!.value]).toEqual([song, song]);
  });
});
