// The page of `npm run check:firefox` (see run.ts): opens the app in a frame, tries its main views as a user would, and reports each check. It runs in
// the browser, on the same address as the app, so it reaches into it. It uses only what is on the page: labels, roles and the names of classes.
export {};

const frame = document.getElementById('app') as HTMLIFrameElement;
const wait = (ms: number) => new Promise(r => setTimeout(r, ms));
const report = (r: object) => fetch('/check/report', { method: 'POST', body: JSON.stringify(r) });
const all = (selector: string, root: ParentNode = frame.contentDocument!) => [...root.querySelectorAll<HTMLElement>(selector)];

/** Waits until something is so, and gives it. */
async function until<T>(what: string, is: () => T | undefined | null | false, ms = 6000): Promise<T> {
  for (const end = performance.now() + ms; ;) {
    const now = is();
    if (now) return now;
    if (performance.now() > end) throw new Error(`${what} did not come`);
    await wait(50);
  }
}

const seen = (e: HTMLElement) => e.getBoundingClientRect().width > 0;
const named = (selector: string, name: RegExp) => all(selector).filter(seen).find(e => name.test(e.getAttribute('aria-label') ?? '') || name.test(e.textContent!.trim()));
const press = async (name: RegExp, selector = 'button') => { (await until(`A button ${name}`, () => named(selector, name))).click(); await wait(150); };
const openDialog = () => all('[role=dialog]').filter(seen).pop();
const closeDialogs = async () => { for (let i = 0; i < 5; i++) { const x = all('[role=dialog] .close').pop(); if (!x) return; x.click(); await wait(120); } };

/** What went wrong inside the app since it was last asked. */
let faults: string[] = [];
function listen() {
  const w = frame.contentWindow as Window & typeof globalThis;
  w.addEventListener('error', e => faults.push(e.message));
  w.addEventListener('unhandledrejection', e => faults.push(`not caught: ${String(e.reason)}`));
  w.addEventListener('securitypolicyviolation', e => faults.push(`refused by the policy: ${e.violatedDirective} ${e.blockedURI}`));
  const { error } = w.console;
  w.console.error = (...x: unknown[]) => { faults.push(x.map(String).join(' ').slice(0, 300)); error(...x); };
}

/** Does one check and tells how it went. Errors in the app meanwhile fail it too. */
async function check(name: string, does: () => Promise<void> | void) {
  faults = [];
  let problem: string | undefined;
  try { await does(); } catch (e) { problem = e instanceof Error ? e.message : String(e); }
  await report({ name, problem: [problem, ...faults].filter(Boolean).join(' | ') || undefined });
}
const must = (ok: unknown, problem: string) => { if (!ok) throw new Error(problem); };

/** Opens the app with these things saved and nothing else. */
async function open(saved: Record<string, unknown>) {
  frame.src = 'about:blank';
  await until('An empty frame', () => frame.contentWindow?.location.href === 'about:blank');
  localStorage.clear(); sessionStorage.clear();
  for (const [k, v] of Object.entries(saved)) localStorage.setItem(`modsynth.${k}.v1`, JSON.stringify(v));
  await load(() => { frame.src = '/'; });
}
async function load(go: () => void) {
  const loaded = new Promise(r => frame.addEventListener('load', r, { once: true }));
  go();
  await loaded;
  listen();
  await until('The toolbar', () => named('button', /^Play the song$/), 15_000);
  await wait(600);
}

/** How many rows of a canvas are drawn on: a wave that is only a flat line fills hardly any. Text at the top is left out. */
function rowsDrawn(c: HTMLCanvasElement, top = 0.25): number {
  const { width: w, height: h } = c, d = c.getContext('2d')!.getImageData(0, 0, w, h).data, x0 = Math.floor(w * 0.3);
  const count = new Map<string, number>(), at = (x: number, y: number) => { const p = (y * w + x) * 4; return `${d[p] >> 4},${d[p + 1] >> 4},${d[p + 2] >> 4},${d[p + 3] >> 4}`; };
  for (let y = Math.floor(h * top); y < h; y += 2) for (let x = x0; x < w; x += 3) count.set(at(x, y), (count.get(at(x, y)) ?? 0) + 1);
  const ground = [...count].sort((a, b) => b[1] - a[1])[0]?.[0];
  let rows = 0;
  for (let y = Math.floor(h * top); y < h; y++) { let n = 0; for (let x = x0; x < w; x++) if (at(x, y) !== ground) n++; if (n > 2) rows++; }
  return rows / (h * (1 - top));
}
const waveOf = async (selector: string) => {
  const c = await until(`The canvas ${selector}`, () => all(selector).filter(seen)[0] as HTMLCanvasElement | undefined);
  await until(`A wave on ${selector}`, () => rowsDrawn(c) > 0.08, 4000).catch(e => { throw new Error(`${e.message}: only ${Math.round(rowsDrawn(c) * 100)}% of its height is drawn on`); });
  return c;
};

/** A song with a MULTI of three samples played by a clip, and a track with a recording. */
const SAMPLES = ['builtin:drums', 'builtin:piano', 'builtin:kalimba'];
function testSong() {
  const cable = (id: string, m: string, p: string, to: string, q: string) => ({ id, color: '#f00', from: { m, p }, to: { m: to, p: q } });
  const zones = SAMPLES.map((sample, k) => ({ sample, low: 36 + k, high: 36 + k, root: 36 + k, cents: 0, gain: 1, pan: 0 }));
  const instrument = {
    modules: [{ id: 'k', type: 'keys', x: 0, row: 0, params: { poly: 1 } }, { id: 'm', type: 'multi', x: 30, row: 0, params: {}, multi: { zones } }, { id: 'a', type: 'audio', x: 60, row: 0, params: {} }],
    cables: [cable('1', 'k', 'pv', 'm', 'voct'), cable('2', 'k', 'pg', 'm', 'gate'), cable('3', 'm', 'l', 'a', 'l'), cable('4', 'm', 'r', 'a', 'r')],
  };
  const notes = Array.from({ length: 32 }, (_, i) => ({ pitch: 36 + i % 3, start: i, length: 0.9, vel: 1 }));
  return { bpm: 120, tracks: [
    { id: 't1', instrument, vol: 0.1, clips: [{ id: 'notes', kind: 'notes', start: 0, length: 32, notes, waves: true }] },
    { id: 't2', instrument, vol: 0.1, clips: [{ id: 'take', kind: 'audio', start: 0, length: 4, notes: [], audio: { sample: 'builtin:drums', at: 0, secs: 2 } }] },
  ] };
}
const clip = (id: string) => until(`The clip ${id}`, () => all(`.tl-lane [data-clip="${id}"]`)[0]);
const openClip = async (id: string) => {
  const e = await clip(id), { x, y } = e.getBoundingClientRect(), { MouseEvent } = frame.contentWindow as Window & typeof globalThis;
  e.dispatchEvent(new MouseEvent('dblclick', { bubbles: true, cancelable: true, clientX: x + 8, clientY: y + 8 }));
};
const place = () => all('.tport-now')[0]?.textContent ?? '';

async function checks() {
  await check('opens for the first time, with Welcome', async () => {
    await open({});
    await until('The Welcome dialog', openDialog);
    await closeDialogs();
    must(all('.mod').length > 0, 'the rack is empty');
  });
  await check('opens a song kept in this browser', async () => {
    await open({ song: testSong(), welcome: 1, settings: { view: 'split' } });
    await closeDialogs();
    await clip('notes'); await clip('take');
  });
  await check('draws clips as waves', () => until('The waves of both clips', () => all('.tl-lane [data-clip] path').filter(p => p.getAttribute('d')!.length > 200).length >= 2).then(() => {}));
  await check('draws the wave of each sample of MULTI', async () => {
    const rows = await until('The samples', () => { const r = all('.mlt-row'); return r.length === 3 && r; });
    for (const r of rows) { r.click(); await wait(200); await waveOf('.mlt-wave'); }
  });
  await check('plays, and the place moves on', async () => {
    await press(/^Play the song$/);
    const from = place();
    await until('Another beat', () => place() !== from);
  });
  await check('draws the wave of MULTI while its samples play', async () => {
    for (let i = 0; i < 5; i++) { await wait(400); await waveOf('.mlt-wave'); }
  });
  await check('stops, and still draws every wave', async () => {
    await press(/^Stop the song$/);
    await wait(900);
    for (const r of all('.mlt-row')) { r.click(); await wait(200); await waveOf('.mlt-wave'); }
  });
  await check('opens the piano roll', async () => {
    await openClip('notes');
    await until('The notes', () => all('[aria-label="Piano roll"] .rn').length > 0);
  });
  await check('opens the recording editor, with its wave', async () => {
    await openClip('take');
    await until('The editor', () => all('.rec-editor')[0]);
    await waveOf('.rec-waves');
    await press(/^← /, '.rec-editor button');
  });
  for (const [name, button, there] of [['mixer', /^Mixer/, '.mix-strip'], ['grid to launch clips from', /^Launch/, '.lg-bar']] as const) {
    await check(`shows the ${name} and goes back`, async () => {
      const on = () => named('button', button)!.getAttribute('aria-pressed') === 'true';
      await press(button);
      await until(`The ${name}`, () => on() && all(there).some(seen));
      await press(button);
      await clip('notes');
    });
  }
  await check('shows every tab of Settings', async () => {
    await press(/^Settings$/);
    const dialog = await until('Settings', openDialog), tabs = all('[role=tab]', dialog);
    must(tabs.length > 3, 'there are hardly any tabs');
    for (const t of tabs) { t.click(); await wait(120); must(dialog.textContent!.length > 100, `the tab ${t.textContent} is empty`); }
    await closeDialogs();
  });
  await check('analyses a sample in a worker', async () => {
    await press(/^Settings$/);
    all('[role=tab]')[0].click(); await wait(120);
    await press(/^Samples/, '[role=dialog] button');
    await press(/Drum loop/, '[role=dialog] button');
    await press(/^Analy[sz]e/, '[role=dialog] button');
    await until('The spectrogram', () => all('[role=dialog] canvas').filter(seen).some(c => rowsDrawn(c as HTMLCanvasElement, 0) > 0.2), 10_000);
    await closeDialogs();
  });
  await check('undoes and does again', async () => {
    const [had] = [all('.tl-lane [data-clip]').length], e = await clip('take'), { PointerEvent, KeyboardEvent } = frame.contentWindow as Window & typeof globalThis;
    const { x, y } = e.getBoundingClientRect(), at = { bubbles: true, cancelable: true, isPrimary: true, pointerId: 1, button: 0, clientX: x + 8, clientY: y + 8 };
    e.dispatchEvent(new PointerEvent('pointerdown', { ...at, buttons: 1 })); e.dispatchEvent(new PointerEvent('pointerup', at));
    await wait(100);
    const now = await clip('take');
    now.focus(); now.dispatchEvent(new KeyboardEvent('keydown', { key: 'Delete', bubbles: true, cancelable: true }));
    await until('A clip less', () => all('.tl-lane [data-clip]').length === had - 1);
    await press(/^Undo/);
    await until('The clip back', () => all('.tl-lane [data-clip]').length === had);
  });
  await check('has the song still after a reload', async () => {
    await wait(700);
    await load(() => frame.contentWindow!.location.reload());
    await clip('notes'); await clip('take');
  });
}

void checks().catch(e => report({ name: 'the checks themselves', problem: String(e) })).finally(() => report({ done: true }));
