// The copy of the app for opening it without a network, on a pretend network: what is kept, what is answered from it, and what is left alone.
import { describe, expect, it } from 'vitest';
import { MANIFEST } from '../../tools/offline';
import { keepsCopy } from '../../src/ui/offlineApp';
import { OfflineCopy, type Asked } from '../../src/worker/offlineCopy';

const HOME = 'https://a.test/kitchen/', STYLES = 'https://fonts.googleapis.com/css2?family=A&display=swap', FONT = 'https://fonts.gstatic.com/a.woff2', FONT2 = 'https://fonts.gstatic.com/b.woff2';
const page = (text: string, type = 'text/html; charset=utf-8', status = 200) => () => new Response(text, { status, headers: { 'content-type': type } });
const first = `<link href="${STYLES}">version 1`;

/** A browser with a network that can be changed or cut, and a store. never: requests that get no answer. */
function browser() {
  const net: Record<string, (() => Response) | 'never'> = {
    [HOME]: page(first), [STYLES]: page(`@font-face{src:url(${FONT})} @font-face{src:url(${FONT2})}`, 'text/css'), [FONT]: page('font a', 'font/woff2'), [FONT2]: page('font b', 'font/woff2'),
  };
  const kept = new Map<string, Response>(), asked: string[] = [], state = { online: true };
  const store = { match: async (k: string) => kept.get(k)?.clone(), put: async (k: string, r: Response) => { if (r.bodyUsed) throw new TypeError('used'); kept.set(k, new Response(await r.text(), r)); } };
  const copy = new OfflineCopy({
    home: HOME, wait: async () => { for (let i = 0; i < 50; i++) await Promise.resolve(); }, caches: { open: async () => store as unknown as Cache },
    fetch: async a => {
      const url = (typeof a === 'string' ? a : a.url).replace(/[?#](?!family).*$/, '');
      asked.push(url);
      if (net[url] === 'never') return new Promise<Response>(() => {});
      if (!state.online || !net[url]) throw new TypeError('no network');
      return (net[url] as () => Response)();
    },
  });
  const ask = (url: string, more: Partial<Asked> = {}) => copy.answer({ url, method: 'GET', mode: 'navigate', ...more });
  /** What the page reads, at once, and then all is kept. */
  const read = async (url: string, more?: Partial<Asked>) => { const a = ask(url, more)!, text = await (await a.response).text(); if (net[HOME] !== 'never') await a.kept; return text; };
  return { net, kept, asked, state, copy, ask, read };
}

describe('the offline copy', () => {
  it('has the page and every font from the first visit, and opens without a network, whatever stands after the address', async () => {
    const b = browser();
    await b.copy.make();
    expect([...b.kept.keys()].sort()).toEqual([HOME, STYLES, FONT, FONT2].sort());
    b.state.online = false;
    for (const url of [HOME, `${HOME}index.html`, `${HOME}?a=1#song=x`]) expect(await b.read(url)).toBe(first);
    expect(await b.read(STYLES, { mode: 'no-cors' })).toContain(FONT);
    expect(await b.read(FONT, { mode: 'cors' })).toBe('font a');
  });

  it('gives the newest page while there is a network, and keeps it', async () => {
    const b = browser();
    await b.copy.make();
    b.net[HOME] = page('version 2');
    expect(await b.read(HOME)).toBe('version 2');
    b.state.online = false;
    expect(await b.read(HOME)).toBe('version 2');
  });

  it('gives the copy when the network is silent or its server out of order, and never keeps a page that is not the app', async () => {
    const b = browser();
    await b.copy.make();
    b.net[HOME] = page('broken', 'text/html', 503);
    expect(await b.read(HOME)).toBe(first);
    b.net[HOME] = page('not here', 'text/html', 404);
    expect(await b.read(HOME)).toBe('not here');
    b.net[HOME] = () => Object.defineProperty(page('sign in')(), 'redirected', { value: true });
    expect(await b.read(HOME)).toBe('sign in');
    b.net[HOME] = 'never';
    expect(await b.read(HOME)).toBe(first);
  });

  it('asks for a font once, and does without fonts that cannot be had', async () => {
    const b = browser();
    delete b.net[FONT2];
    await b.copy.make();
    b.asked.length = 0;
    await b.read(FONT, { mode: 'cors' });
    expect(b.asked).toEqual([]);
    const none = browser();
    delete none.net[STYLES];
    await none.copy.make();
    expect([...none.kept.keys()]).toEqual([HOME]);
    // A font first asked for later is kept then
    expect(await none.read(FONT, { mode: 'cors' })).toBe('font a');
    expect(none.kept.has(FONT)).toBe(true);
  });

  it('is not made of a page that cannot be had, and fails as the browser would where there is none', async () => {
    const b = browser();
    b.net[HOME] = page('no', 'text/html', 404);
    await expect(b.copy.make()).rejects.toThrow(/could not be kept/);
    b.state.online = false;
    await expect(b.ask(HOME)!.response).rejects.toThrow(/no network/);
  });

  it('leaves everything else to the browser', () => {
    const b = browser();
    expect(b.ask('https://api.anthropic.com/v1/messages', { method: 'POST', mode: 'cors' })).toBeUndefined();
    expect(b.ask('https://api.anthropic.com/v1/models', { mode: 'cors' })).toBeUndefined();
    expect(b.ask(`${HOME}icon-192.png`)).toBeUndefined();
    expect(b.ask('https://a.test/another-app/')).toBeUndefined();
    expect(b.asked).toEqual([]);
  });
});

describe('where a copy is kept', () => {
  const site = { secure: true, host: 'a.test', framed: false, build: true };
  it('is on a site of its own, but not where builds are tried out, in frames, or without a worker', () => {
    expect([site, { ...site, host: 'app.localhost' }].map(keepsCopy)).toEqual([true, true]);
    expect([{ ...site, host: 'localhost' }, { ...site, host: '127.0.0.1' }, { ...site, framed: true }, { ...site, build: false }, { ...site, secure: false }].map(keepsCopy)).toEqual([false, false, false, false, false]);
  });

  it('can be in any folder of a site', () => {
    expect([MANIFEST.start_url, MANIFEST.scope, ...MANIFEST.icons.map(i => i.src)].every(u => !/^(\/|https?:)/.test(u))).toBe(true);
  });
});
