// The recordings of frozen tracks, made one after another as the song needs them (core/freeze.ts says what each depends on). While one is not
// ready, its track plays from its instrument, so a frozen track never sounds wrong and can be changed like any other. Observer: the app plays
// what is ready, and the heads of the tracks show how far the others are.
import { frozenNeed, frozenPart, isFrozen, soundPieces, type FrozenNeed, type FrozenPart } from '../core/freeze';
import type { Song, Track } from '../core/song';
import { frozenSound, type FrozenSound } from './frozenPlayer';
import type { FrozenStore, KeptSound } from './frozenStore';

/** How long a frozen track must stay as it is before it is recorded again, in ms: a knob turned passes many by. */
const SETTLE = 1500;
/** The most sound held in memory, in bytes. */
const MOST = 900_000_000;

/** What does the work (Strategy), so that tests need no audio. */
export interface FrozenParts {
  /** Records a part. Rejects once `cancelled` says so. */
  render(p: FrozenPart, onProgress: (done: number) => void, cancelled: () => boolean): Promise<{ channels: readonly Float32Array[]; rate: number }>;
  store: Pick<FrozenStore, 'get' | 'put' | 'forget'>;
  /** Tells versions of the app apart, as another may sound different. */
  version: string;
}

/** How a frozen track is doing: played as a recording, being recorded (or waiting for its turn), or why it cannot be. */
export type FrozenState = 'ready' | 'making' | 'empty' | 'full' | 'failed';

interface Wanted { need: FrozenNeed; part: FrozenPart }

/** The recordings of the frozen tracks of the song. */
export class FrozenTracks {
  private readonly made = new Map<string, FrozenSound>();
  private readonly failed = new Map<string, 'full' | 'failed'>();
  /** What the song needs now, by track. */
  private wanted: ReadonlyMap<string, Wanted | null> = new Map();
  private now?: { key: string; done: number };
  private working = false;
  /** When recording may begin, on the page's clock. */
  private due = 0;
  private count = 0;
  private readonly listeners = new Set<() => void>();
  private readonly needs = new WeakMap<Track, { by: string; wanted: Wanted }>();

  constructor(private readonly parts: FrozenParts) {}

  /** Calls cb when a recording is ready, and as one is made. Returns a function that stops listening. */
  readonly subscribe = (cb: () => void) => {
    this.listeners.add(cb);
    return () => { this.listeners.delete(cb); };
  };
  private tell() { this.listeners.forEach(cb => cb()); }

  /** Goes up whenever another recording is ready, or gone. */
  readonly version = () => this.count;

  /** The recordings that are ready for the frozen tracks of a song, as it is now. */
  soundsFor(s: Song): ReadonlyMap<string, FrozenSound> {
    const out = new Map<string, FrozenSound>();
    for (const [id, w] of this.needed(s)) { const sound = w && this.made.get(w.need.key); if (sound) out.set(id, sound); }
    return out;
  }

  /** Has the recordings made that a song needs, and lets go of the others. */
  want(s: Song) {
    const before = this.wanted;
    this.wanted = this.needed(s);
    const keys = new Set([...this.wanted.values()].map(w => w?.need.key));
    for (const key of [...this.made.keys()]) if (!keys.has(key)) this.made.delete(key);
    for (const key of [...this.failed.keys()]) if (!keys.has(key) || this.failed.get(key) === 'full') this.failed.delete(key);
    // One just frozen is recorded at once; one that was changed, when it has been left alone for a while
    if ([...this.wanted].some(([id, w]) => w && before.has(id) && before.get(id)?.need.key !== w.need.key)) this.due = performance.now() + SETTLE;
    void this.work();
    this.tell();
  }

  /** How a track of the song last given is doing, or null if it is not frozen. */
  stateOf(trackId: string): FrozenState | null {
    const w = this.wanted.get(trackId);
    if (w === undefined) return null;
    return w === null ? 'empty' : this.made.has(w.need.key) ? 'ready' : this.failed.get(w.need.key) ?? 'making';
  }

  /** How much of a track is recorded, 0 to 1. */
  progressOf(trackId: string): number { return this.now && this.now.key === this.wanted.get(trackId)?.need.key ? this.now.done : 0; }

  /** Told that the sound of some samples came or went in this browser: recordings with them are made anew. */
  samplesChanged(ids: ReadonlySet<string>) {
    const keys = [...this.wanted.values()].flatMap(w => (w?.need.samples.some(x => ids.has(x)) ? [w.need.key] : []));
    if (!keys.length) return;
    for (const k of keys) { this.made.delete(k); this.failed.delete(k); if (this.now?.key === k) this.now = undefined; }
    this.count++;
    this.tell();
    void this.parts.store.forget(keys).then(() => this.work());
  }

  /** What each frozen track needs: null where there is nothing to record. */
  private needed(s: Song): Map<string, Wanted | null> {
    const out = new Map<string, Wanted | null>();
    for (const t of s.tracks) if (isFrozen(t)) out.set(t.id, this.needOf(s, t));
    return out;
  }

  /** Worked out once for a track that stays the same, as the song changes with every step of a knob. */
  private needOf(s: Song, t: Track): Wanted | null {
    const part = frozenPart(s, t);
    if (!part) return null;
    const by = JSON.stringify([part.to, { ...part.song, tracks: [] }]), had = this.needs.get(t);
    if (had?.by === by) return had.wanted;
    const wanted = { part, need: frozenNeed(part, this.parts.version) };
    this.needs.set(t, { by, wanted });
    return wanted;
  }

  /** Makes what is missing, one after another: two at once would leave less of the computer for the song that plays. */
  private async work() {
    if (this.working) return;
    this.working = true;
    try {
      for (;;) {
        const next = [...this.wanted.values()].find(w => w && !this.made.has(w.need.key) && !this.failed.has(w.need.key));
        if (!next) break;
        const wait = this.due - performance.now();
        if (wait > 0) { await new Promise(r => setTimeout(r, wait)); continue; }
        await this.make(next);
      }
    } finally { this.working = false; }
  }

  private async make({ need: { key }, part }: Wanted) {
    const now = this.now = { key, done: 0 }, { store, render } = this.parts;
    const stale = () => this.now !== now || ![...this.wanted.values()].some(w => w?.need.key === key);
    try {
      const had = await store.get(key);
      let kept: KeptSound | null = had;
      if (!kept && !stale()) {
        const { channels, rate } = await render(part, done => {
          if (Math.floor(done * 100) === Math.floor(now.done * 100)) return;
          now.done = done;
          this.tell();
        }, stale);
        kept = { rate, pieces: soundPieces(channels, rate) };
      }
      if (stale() || !kept) return;
      const sound = frozenSound(kept.pieces, kept.rate), held = [...this.made.values()].reduce((n, x) => n + x.bytes, 0);
      if (held + sound.bytes > MOST) this.failed.set(key, 'full');
      else {
        this.made.set(key, sound);
        this.count++;
        if (!had) void store.put(key, kept);
      }
    } catch {
      if (!stale()) this.failed.set(key, 'failed');
    } finally {
      if (this.now === now) this.now = undefined;
      this.tell();
    }
  }
}
