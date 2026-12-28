// Which tab this is, so that tabs of one browser keep apart what is each one's own. The name lies in sessionStorage, which a tab has over a
// reload, but which is copied when a tab is duplicated. So a name counts only while a lock of the browser (Web Locks) is held on it, which only
// one tab can, and which the browser lets go of when the page closes, however it does. See decision 185.

const KEY = 'modsynth.tab.v1';
/** How often, and how long apart in ms, the name this tab had is tried: the page before a reload may let go of it a little late. */
const TRIES = 5, APART_MS = 60;

/** The tab's hold on names. Without locks, as in an old browser, it never holds one. */
export class TabClaim {
  constructor(private readonly locks: () => Pick<LockManager, 'request'> | undefined, private readonly session: () => Pick<Storage, 'getItem' | 'setItem'>,
    private readonly prefix = 'modsynth-tab-') {}

  /** The name this tab had before the page was loaded, or the tab it is a copy of. */
  get left(): string | null { try { return this.session().getItem(KEY); } catch { return null; } }

  /** Takes a name for as long as the page is open, and returns whether it could. again: whether to try a few times. */
  async take(name: string, again = false): Promise<boolean> {
    for (let i = 0; i < (again ? TRIES : 1); i++) {
      if (i) await new Promise(r => setTimeout(r, APART_MS));
      if (!await this.#hold(name)) continue;
      try { this.session().setItem(KEY, name); } catch { /* it has another name after a reload */ }
      return true;
    }
    return false;
  }

  /** Does something with a name while no tab holds it, and none can take it; not at all if one does. */
  async whileFree(name: string, work: () => Promise<void>): Promise<void> {
    await this.locks()?.request(this.prefix + name, { ifAvailable: true }, async lock => { if (lock) await work(); });
  }

  #hold(name: string): Promise<boolean> {
    const locks = this.locks();
    if (!locks) return Promise.resolve(false);
    return new Promise(tell => {
      // Held until this promise resolves, which it never does
      locks.request(this.prefix + name, { ifAvailable: true }, lock => { tell(!!lock); return lock ? new Promise<void>(() => {}) : undefined; }).catch(() => tell(false));
    });
  }
}

/** This tab. */
export const thisTab = new TabClaim(() => (typeof navigator === 'undefined' ? undefined : navigator.locks), () => sessionStorage);
