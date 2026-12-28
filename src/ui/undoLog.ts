// Keeps the undo history over a reload of the page, and after a browser has closed it: in IndexedDB, one log for each tab, which no other tab
// writes to (tabClaim.ts). A log goes with the song it was made on, and is let go of if another one is open. See decision 185.
import { KeptValues } from '../audio/keptValues';
import { recheckTypes } from '../core/patch';
import { shared } from '../core/shared';
import { isOtherSong, sanitizeSong, updateInstruments, type Song } from '../core/song';
import { UndoParts } from '../core/undoParts';
import { UndoStack, type Snapshot, type StepName } from '../core/undoStack';
import { BUILD } from '../buildInfo';
import { reopened } from './songLibrary';
import { thisTab, type TabClaim } from './tabClaim';

/** How many steps are kept, each way. */
const MOST_STEPS = 50;
/** How long after a change the log is written, in ms, as the song is. */
const SETTLE_MS = 400;
/** Logs of closed tabs: how many are kept, for how long in ms, and how long after the start the others are deleted. */
const MOST_LOGS = 5, KEEP_MS = 7 * 24 * 3600_000, TIDY_AFTER_MS = 10_000;

/** A step as it is stored: its name and time, and the id of its song. */
interface StoredStep extends StepName { song: string }
/** What says which parts are in a log: the ids of its songs. It lies under the tab's name, and each part under that, "/" and its id. */
interface Index { version: string; saved: number; song: string; past: StoredStep[]; future: StoredStep[] }
/** A log read back. */
interface Log { saved: number; song: Song; past: Snapshot<Song>[]; future: Snapshot<Song>[] }
/** What a page starts with. */
export interface UndoStart { song: Song; undo: UndoStack<Song> }

const isIndex = (x: unknown): x is Index => !!x && typeof x === 'object' && typeof (x as Index).song === 'string' && [(x as Index).past, (x as Index).future]
  .every(l => Array.isArray(l) && l.every(s => typeof s?.label === 'string' && typeof s.song === 'string' && (s.at === undefined || Number.isFinite(s.at))));

/** Whether two songs say the same. a may hold fields that are undefined, which a song read from text has not. */
const alike = (a: Song, b: Song) => { const text = sanitizeSong(JSON.parse(JSON.stringify(a))); return !!text && shared(text, b) === text; };

/** The log of this tab: read once, as the page starts, and written behind the changes. */
export class UndoLog {
  readonly #parts = new UndoParts();
  #name: string | null = null;
  #song: Song | null = null;
  #undo = new UndoStack<Song>();
  #timer: ReturnType<typeof setTimeout> | undefined;
  #writing: Promise<void> | null = null;
  #waiting = false;

  /** version: of the app. Steps of another are checked as a song from a file is. */
  constructor(private readonly db: Pick<KeptValues, 'names' | 'get' | 'within' | 'change'>, private readonly tab: Pick<TabClaim, 'left' | 'take' | 'whileFree'>,
    private readonly version: string, private readonly now = () => Date.now()) {}

  /** The history for the song the page starts with, and that song as the history has it. own: the song is this tab's, and not the last one any tab had. */
  async open(song: Song, own: boolean): Promise<UndoStart> {
    let log: Log | null = null;
    try { log = await this.#find(song, own); } catch { /* damaged, or no storage: undo starts afresh */ }
    if (!log) this.#parts.forget();
    this.#undo = new UndoStack<Song>(undefined, log ?? undefined);
    this.#undo.onChange = () => this.#later();
    if (this.#name) setTimeout(() => void this.tidy().catch(() => { /* another time */ }), TIDY_AFTER_MS);
    return { song: log?.song ?? song, undo: this.#undo };
  }

  /** Notes the song as it is now, and writes the log a moment later. */
  changed(song: Song) { this.#song = song; this.#later(); }

  /** Writes now what is waiting, such as when the page is going away: it may not come to its end then, which open() allows for. */
  async flush(): Promise<void> {
    clearTimeout(this.#timer);
    this.#timer = undefined;
    if (!this.#name || !this.#song) return;
    this.#waiting = true;
    await (this.#writing ??= this.#writeAll().finally(() => { this.#writing = null; }));
  }

  /** Deletes the logs of closed tabs that are old or too many. */
  async tidy(): Promise<void> {
    const names = await this.db.names(), closed = (await this.#logs(names)).filter(l => l.name !== this.#name);
    const keep = new Set(closed.filter(l => this.now() - l.saved < KEEP_MS).slice(0, MOST_LOGS).map(l => l.name));
    for (const name of new Set(names.map(n => n.split('/')[0]))) {
      if (name !== this.#name && !keep.has(name)) await this.tab.whileFree(name, () => this.#wipe(name));
    }
  }

  #later() {
    clearTimeout(this.#timer);
    this.#timer = setTimeout(() => void this.flush(), SETTLE_MS);
  }

  /** Takes a name for this tab, and returns the log that goes on, if there is one. */
  async #find(song: Song, own: boolean): Promise<Log | null> {
    const { left } = this.tab;
    if (left && await this.tab.take(left, true)) {
      this.#name = left;
      let log: Log | null = null;
      try { log = this.#fitting(await this.#read(left), song, own); } finally { if (!log) await this.#wipe(left); }
      return log;
    }
    if (!left) {
      // A new tab, or one whose browser forgot it: it goes on where the last closed one with this song was
      for (const { name } of (await this.#logs(await this.db.names())).slice(0, MOST_LOGS)) {
        const log = this.#fitting(await this.#read(name).catch(() => null), song, false);
        if (!log || !await this.tab.take(name)) continue;
        this.#name = name;
        return log;
      }
    }
    const name = crypto.randomUUID();
    if (!await this.tab.take(name)) return null;
    this.#name = name;
    // A copy of a tab still open starts with a copy of its log
    const log = left ? this.#fitting(await this.#read(left), song, false) : null;
    this.#parts.forget();
    return log;
  }

  /**
   * A log if it goes with a song, with that as its song. own: both are this tab's, so that where they differ only the last changes had not been
   * written yet: they become a step of their own.
   */
  #fitting(log: Log | null, song: Song, own: boolean): Log | null {
    if (!log) return null;
    if (alike(log.song, song)) return log;
    if (!own || isOtherSong(log.song, song)) return null;
    return { ...log, song: shared(log.song, song), past: [...log.past, { value: log.song, label: 'Latest changes', at: log.saved }], future: [] };
  }

  async #read(name: string): Promise<Log | null> {
    const all = await this.db.within(name, `${name}0`), index = all.get(name); // "0" comes right after "/"
    if (!isIndex(index)) return null;
    const songs = this.#parts.load([index.song, ...[...index.past, ...index.future].map(s => s.song)], new Map([...all].filter(([k]) => k !== name).map(([k, v]) => [k.slice(name.length + 1), v])));
    // Modules may have been installed or removed since, or the app may be a newer one
    const same = index.version === this.version;
    let before = songs[0];
    const checked = new Map<Song, Song>();
    const check = (s: Song): Song => {
      const known = checked.get(s);
      if (known) return known;
      const read = same ? updateInstruments(s, recheckTypes) : sanitizeSong(s);
      if (!read) throw new Error('A step of the undo history is damaged.');
      const good = same ? read : reopened(read); // as the song open is read back, which must be alike
      // One that is as it was stays the very same object, which is known to be stored; one that is not still shares what it can with the others
      const as = shared(s, good), out = as === s ? s : shared(before, as);
      checked.set(s, out);
      return before = out;
    };
    const [song, ...values] = songs.map(check), steps = [...index.past, ...index.future].map(({ song: _, ...name }, i) => ({ ...name, value: values[i] }));
    return { saved: Number(index.saved) || 0, song, past: steps.slice(0, index.past.length), future: steps.slice(index.past.length) };
  }

  /** What logs there are, the newest first. */
  async #logs(names: readonly string[]): Promise<{ name: string; saved: number }[]> {
    const found = await Promise.all(names.filter(n => !n.includes('/')).map(async name => ({ name, index: await this.db.get(name) })));
    return found.flatMap(({ name, index }) => (isIndex(index) ? [{ name, saved: Number(index.saved) || 0 }] : [])).sort((a, b) => b.saved - a.saved);
  }

  async #wipe(name: string) { await this.db.change(new Map(), [...(await this.db.within(name, `${name}0`)).keys()]); }

  /** Writes until nothing waits. */
  async #writeAll() {
    const name = this.#name!;
    while (this.#waiting) {
      this.#waiting = false;
      const song = this.#song!, { past, future } = this.#undo.kept(MOST_STEPS);
      const { songs, fresh, gone } = this.#parts.store([song, ...past.map(s => s.value), ...future.map(s => s.value)]);
      const steps = [...past, ...future].map(({ value: _, ...name }, i) => ({ ...name, song: songs[i + 1] }));
      const index: Index = { version: this.version, saved: this.now(), song: songs[0], past: steps.slice(0, past.length), future: steps.slice(past.length) };
      try {
        await this.db.change(new Map([[name, index], ...[...fresh].map(([id, x]) => [`${name}/${id}`, x] as const)]), gone.map(id => `${name}/${id}`));
      } catch {
        // No room, most likely: the log makes way for what matters more, and is tried again whole at the next change
        this.#parts.forget();
        await this.#wipe(name).catch(() => { /* nor does it let go */ });
        return;
      }
    }
  }
}

/** The log of the app. */
export const undoLog = new UndoLog(new KeptValues('modsynth-undo', 'logs'), thisTab, `${BUILD.commit} ${BUILD.time}`);
