// Where the lists of saved songs, instruments, sub-patches, module presets and rack templates are kept: IndexedDB, as they can outgrow the 5 MB of localStorage,
// where they were before. The stores read and write a list at once, as they did there (Facade): it is held in memory, and written behind. See decision 147.
import { KeptValues } from '../audio/keptValues';
import { mergedLists } from '../core/savedLists';
import { savedChanged } from './savedChanges';

/** The lists kept here, by the keys they had in localStorage, which backups still give them. */
export const LIST_KEYS = ['modsynth.songs.v1', 'modsynth.library.v1', 'modsynth.subs.v1', 'modsynth.modpresets.v1', 'modsynth.templates.v1'] as const;
/** Tells, in localStorage, that IndexedDB has lists: so that they are known to be missing when it cannot be read. */
const MARK = 'modsynth.listsmoved.v1';
/** How long the app waits for IndexedDB as it starts, in ms, before it goes on without. */
const PATIENCE = 4000;

/** The database: a value is {text}, the list as JSON. */
type Database = Pick<KeptValues, 'all' | 'get' | 'put' | 'forget'>;
/** What tells the other tabs which list has changed. */
type Channel = Pick<BroadcastChannel, 'postMessage' | 'onmessage'>;

const textOf = (x: unknown) => { const t = (x as { text?: unknown } | undefined)?.text; return typeof t === 'string' ? t : null; };

/** The lists, by key. Until `open`, and where IndexedDB cannot be used, they are in localStorage as before. */
export class SavedLists {
  /** What each list is now; undefined while they are in localStorage. */
  #texts?: Map<string, string>;
  /** Lists still to be written, and the one being written. */
  readonly #waiting = new Set<string>();
  #writing?: string;
  #work: Promise<void> = Promise.resolve();
  /** What localStorage has of a list that is, or soon will be, in IndexedDB too. It goes once that is so. */
  readonly #left = new Map<string, string>();
  /** Lists whose last change IndexedDB would not take, so that what it has is older. */
  readonly #failed = new Set<string>();
  /** Counts changes, so that a list read meanwhile is known to be old. */
  #changes = 0;
  #lost = false;
  #unread = false;

  /** onLost: told when a list could be written nowhere, so that it lasts only until the page closes, and when all is well again. */
  constructor(private readonly db: Database, private readonly local: () => Storage, private readonly channel?: Channel, public onLost?: (lost: boolean) => void) {}

  /** Whether there are lists in IndexedDB that could not be read. */
  get unread() { return this.#unread; }

  /** Whether a key is of a list kept in IndexedDB. */
  has(key: string) { return !!this.#texts && (LIST_KEYS as readonly string[]).includes(key); }

  /** Reads the lists, and moves there what localStorage has of them. To be awaited before anything reads one. It never rejects. */
  async open(): Promise<void> {
    let timer: ReturnType<typeof setTimeout> | undefined, all: Map<string, unknown>;
    try {
      all = await Promise.race([this.db.all(), new Promise<never>((_, no) => { timer = setTimeout(() => no(new Error('slow')), PATIENCE); })]);
    } catch { this.#unread = this.#local(MARK) !== null; return; } finally { clearTimeout(timer); }
    this.#texts = new Map();
    for (const key of LIST_KEYS) {
      const kept = textOf(all.get(key)), left = this.#local(key), text = kept !== null && left !== null ? mergedLists(kept, left) : kept ?? left;
      if (text !== null) this.#texts.set(key, text);
      if (left !== null) { this.#left.set(key, left); this.#later(key); }
    }
    if (all.size) this.#mark();
    if (this.channel) this.channel.onmessage = e => { void this.#reread(String(e.data)); };
  }

  /** A list as text, or null if there is none. */
  getItem(key: string): string | null { return this.#texts ? this.#texts.get(key) ?? null : this.local().getItem(key); }

  /** Changes a list. Throws, as localStorage does, only where the lists are still there. */
  setItem(key: string, text: string) {
    if (!this.#texts) { this.local().setItem(key, text); return; }
    this.#texts.set(key, text);
    this.#changes++;
    this.#later(key);
  }

  /** All lists that IndexedDB keeps, by key. */
  texts(): Record<string, string> { return Object.fromEntries(this.#texts ?? []); }

  /** Puts other lists in place of all of them. Rejects, with the lists as they were, if there is no room. */
  async replace(texts: Record<string, string>): Promise<void> {
    if (!this.#texts) return;
    await this.settled();
    const before = this.texts();
    const put = async (all: Record<string, string>) => {
      for (const key of LIST_KEYS) await (key in all ? this.db.put(key, { text: all[key] }) : this.db.forget([key]));
    };
    try { await put(texts); } catch (e) { await put(before).catch(() => { /* memory still has them */ }); throw e; }
    this.#failed.clear();
    this.#texts = new Map(LIST_KEYS.flatMap(k => (k in texts ? [[k, texts[k]] as const] : [])));
    this.#changes++;
    LIST_KEYS.forEach(k => this.channel?.postMessage(k));
  }

  /** Resolves once everything changed so far is written, or could not be. */
  settled(): Promise<void> { return this.#work; }

  /** For when the page goes away: leaves what is not written yet in localStorage, if it has room, from where the next start takes it. */
  leave() { for (const key of [...this.#waiting, ...(this.#writing ? [this.#writing] : [])]) this.#leave(key); }

  /** Reads the lists again, as another tab may have changed them while this one slept. */
  async refresh(): Promise<void> { for (const key of LIST_KEYS) await this.#reread(key); }

  #local(key: string): string | null { try { return this.local().getItem(key); } catch { return null; } }
  #mark() { try { if (this.local().getItem(MARK) === null) this.local().setItem(MARK, '1'); } catch { /* only a warning would be missing */ } }

  /** Writes a list after those before it. Changed again meanwhile, it is written once more. */
  #later(key: string) {
    if (this.#waiting.has(key)) return;
    this.#waiting.add(key);
    this.#work = this.#work.then(() => this.#write(key));
  }

  async #write(key: string) {
    this.#waiting.delete(key);
    this.#writing = key;
    const text = this.#texts!.get(key)!, left = this.#left.get(key);
    try {
      await this.db.put(key, { text });
      if (left !== undefined) {
        // The other copy goes only when this one is seen to be there, and not if someone changed it since
        if (textOf(await this.db.get(key)) !== text) throw new Error('not kept');
        this.#left.delete(key);
        if (this.#local(key) === left) this.local().removeItem(key);
      }
      this.#failed.delete(key);
      this.#mark();
      this.channel?.postMessage(key);
      this.#tell(false);
    } catch {
      this.#failed.add(key);
      this.#tell(!this.#leave(key));
    }
    this.#writing = undefined;
  }

  /** Puts a list in localStorage for the next start. False if it has no room. */
  #leave(key: string): boolean {
    const text = this.#texts?.get(key);
    if (text === undefined) return true;
    try { this.local().setItem(key, text); } catch { return false; }
    this.#left.set(key, text);
    return true;
  }

  #tell(lost: boolean) {
    if (lost === this.#lost) return;
    this.#lost = lost;
    this.onLost?.(lost);
  }

  /** Takes a list as another tab left it, unless what is here is newer. */
  async #reread(key: string) {
    if (!this.has(key) || this.#waiting.has(key) || this.#writing === key || this.#failed.has(key)) return;
    const at = this.#changes;
    let text: string | null;
    try { text = textOf(await this.db.get(key)); } catch { return; }
    if (at !== this.#changes || text === this.getItem(key)) return;
    if (text === null) this.#texts!.delete(key); else this.#texts!.set(key, text);
    savedChanged();
  }
}

/** The channel between the tabs, where the browser has one. */
const tabs = () => { try { return typeof BroadcastChannel === 'undefined' || typeof document === 'undefined' ? undefined : new BroadcastChannel('modsynth-lists'); } catch { return undefined; } };

/** The app's lists. */
export const savedLists = new SavedLists(new KeptValues('modsynth-lists', 'lists'), () => localStorage, tabs());
