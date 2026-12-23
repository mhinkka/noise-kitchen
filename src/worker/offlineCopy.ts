// The copy of the app that a browser keeps, for opening it without a network: what goes in, and when it is used. The rules of the service
// worker (serviceWorker.ts), with the browser's parts given to them, so that tests can play the network.
// The page always comes from the network while there is one, so nobody is left on an old version. See decision 105.

/** What the copy needs of a request. */
export interface Asked { url: string; method: string; mode: string }

/** The parts of the browser it works with. home: the address of the app's page; wait: resolves after some milliseconds. */
export interface OfflineParts {
  caches: Pick<CacheStorage, 'open'>;
  fetch(input: string | Asked): Promise<Response>;
  home: string;
  wait(ms: number): Promise<void>;
}

/** An answer to a request, and the work of keeping it, which may take longer. */
export interface Answer { response: Promise<Response>; kept: Promise<unknown> }

/** The name of the store. Other sites of the same address have theirs. */
const STORE = 'noise-kitchen-offline-v1';
/** How long the network may take to begin its answer before the copy is shown. */
const PATIENCE_MS = 4000;
const FONT_STYLES = 'https://fonts.googleapis.com/', FONT_FILES = 'https://fonts.gstatic.com/';

const matches = (text: string, pattern: RegExp) => [...new Set([...text.matchAll(pattern)].map(m => m[1].replace(/&amp;/g, '&')))];

/** Keeps the app's page and its fonts, and answers from them when the network does not. */
export class OfflineCopy {
  constructor(private readonly parts: OfflineParts) {}

  /** Makes the first copy. Fails if the page cannot be had; without the fonts the app shows in others. */
  async make(): Promise<void> {
    const page = await this.parts.fetch(this.parts.home);
    if (!this.isPage(page)) throw new Error('The page could not be kept.');
    const html = await page.clone().text();
    await (await this.store()).put(this.parts.home, page);
    await Promise.allSettled(matches(html, /href="(https:\/\/fonts\.googleapis\.com\/css[^"]*)"/g).map(url => this.keepFonts(url)));
  }

  /** The answer to a request, or undefined to leave it to the browser: anything but the app's page and its fonts, as the assistant's questions are. */
  answer(asked: Asked): Answer | undefined {
    if (asked.method !== 'GET') return undefined;
    if (asked.mode === 'navigate') return this.isHome(asked.url) ? this.freshFirst(asked, this.parts.home, r => this.isPage(r)) : undefined;
    // Asked for by address, as the page asks for the styles in a way whose answer cannot be looked into
    if (asked.url.startsWith(FONT_STYLES)) return this.freshFirst(asked.url, asked.url, r => r.ok);
    if (asked.url.startsWith(FONT_FILES)) return this.keptFirst(asked.url);
    return undefined;
  }

  private store() { return this.parts.caches.open(STORE); }

  /** Whether an address is the app's page, whatever stands after ? or #. */
  private isHome(url: string): boolean {
    const plain = url.replace(/[?#].*$/, '');
    return plain === this.parts.home || plain === `${this.parts.home}index.html`;
  }

  /** Whether an answer is the page itself, and not that of a network that asks to sign in first, nor an error. */
  private isPage(r: Response): boolean {
    return r.ok && !r.redirected && /^text\/html/i.test(r.headers.get('content-type') ?? '');
  }

  /** From the network, keeping what came; from the copy if the network fails, is slow to answer, or its server is out of order. */
  private freshFirst(ask: string | Asked, key: string, good: (r: Response) => boolean): Answer {
    const fresh = this.parts.fetch(ask), copy = this.store().then(s => s.match(key));
    const kept = fresh.then(r => (good(r) ? this.keep(key, r) : undefined)).catch(() => {});
    const late = this.parts.wait(PATIENCE_MS).then(() => copy);
    const response = (async () => {
      const first = await Promise.race([fresh.catch(() => undefined), late]);
      return (first && first.status < 500 ? first : undefined) ?? await copy ?? await fresh;
    })();
    return { response, kept };
  }

  /** From the copy, which never grows old: another version of a font has another address. */
  private keptFirst(url: string): Answer {
    let kept: Promise<unknown> | undefined;
    const response = this.store().then(s => s.match(url)).then(async old => {
      if (old) return old;
      const r = await this.parts.fetch(url);
      if (r.ok) kept = this.keep(url, r);
      return r;
    });
    return { response, kept: response.then(() => kept).catch(() => {}) };
  }

  /** Keeps an answer that is on its way to the page. Copied at once, as it can be read only once and the page reads it as soon as it has it. */
  private keep(key: string, r: Response): Promise<void> {
    const twin = r.clone();
    return this.store().then(s => s.put(key, twin));
  }

  /** Keeps a stylesheet of fonts and every font it names, as the letters of a song's name may need any of them. */
  private async keepFonts(url: string): Promise<void> {
    const css = await this.parts.fetch(url), store = await this.store();
    if (!css.ok) return;
    const text = await css.clone().text();
    await store.put(url, css);
    await Promise.allSettled(matches(text, /url\((https:\/\/fonts\.gstatic\.com\/[^)]+)\)/g).map(async file => {
      const font = await this.parts.fetch(file);
      if (font.ok) await store.put(file, font);
    }));
  }
}
