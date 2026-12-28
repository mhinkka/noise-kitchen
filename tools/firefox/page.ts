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
    { id: 't2', instrument, vol: 0.1, clips: [{ id: 'take', kind: 'audio', start: 0, length: 4, notes: [], audio: { sample: 'builtin:drums', at: 0, secs: 2 } },
      // Goes on for two seconds after its recording has ended
      { id: 'late', kind: 'audio', start: 8, length: 8, notes: [], audio: { sample: 'builtin:drums', at: 0, secs: 2 } }] },
  ] };
}
/** A WAV file of 16 bits and one channel. */
function wavOf(x: Float32Array): ArrayBuffer {
  const v = new DataView(new ArrayBuffer(44 + 2 * x.length)), text = (at: number, s: string) => [...s].forEach((c, i) => v.setUint8(at + i, c.charCodeAt(0)));
  text(0, 'RIFF'); text(8, 'WAVEfmt '); text(36, 'data');
  for (const [at, n] of [[4, 36 + 2 * x.length], [16, 16], [24, 44100], [28, 88200], [40, 2 * x.length]]) v.setUint32(at, n, true);
  for (const [at, n] of [[20, 1], [22, 1], [32, 2], [34, 16]]) v.setUint16(at, n, true);
  x.forEach((y, i) => v.setInt16(44 + 2 * i, y * 32000, true));
  return v.buffer as ArrayBuffer;
}

/** A song with a WAVE of four voices, which sounds by itself, shown by a SCOPE. */
function waveSong() {
  const cable = (id: string, m: string, p: string, to: string, q: string) => ({ id, color: '#f00', from: { m, p }, to: { m: to, p: q } });
  const module = (id: string, type: string, params = {}) => ({ id, type, params });
  return { bpm: 120, tracks: [{ id: 't1', vol: 0.1, clips: [], instrument: {
    modules: [module('k', 'keys'), { ...module('w', 'wave', { pos: 0.5, warp: 0.5, uni: 3 }), wave: { built: 'fm' } }, module('s', 'scope'), module('a', 'audio')],
    cables: [cable('1', 'k', 'pv', 'w', 'voct'), cable('2', 'w', 'out', 's', 'ch1'), cable('3', 'w', 'out', 'a', 'l')],
  } }] };
}
const clip = (id: string) => until(`The clip ${id}`, () => all(`.tl-lane [data-clip="${id}"]`)[0]);
const openClip = async (id: string) => {
  const e = await clip(id), { x, y } = e.getBoundingClientRect(), { MouseEvent } = frame.contentWindow as Window & typeof globalThis;
  e.dispatchEvent(new MouseEvent('dblclick', { bubbles: true, cancelable: true, clientX: x + 8, clientY: y + 8 }));
};
const place = () => all('.tport-now')[0]?.textContent ?? '';

/** Sends a paste as Ctrl+V in the page does, and says whether the app took it. Firefox takes the text of an event made by a script in fields of its own, not as clipboardData. */
const paste = (what: object, at: Element) => {
  const e = new (frame.contentWindow as Window & typeof globalThis).ClipboardEvent('paste', { bubbles: true, cancelable: true, data: JSON.stringify(what), dataType: 'text/plain' } as ClipboardEventInit);
  at.dispatchEvent(e);
  return e.defaultPrevented;
};

async function checks() {
  await check('opens for the first time, with Welcome', async () => {
    await open({});
    await until('The Welcome dialog', openDialog);
    await closeDialogs();
    must(all('.mod').length > 0, 'the rack is empty');
  });
  await check('pastes a song from another browser over Welcome', async () => {
    await open({});
    await until('The Welcome dialog', openDialog);
    must(paste({ format: 'noise-kitchen-song', version: 1, song: { ...testSong(), name: 'From afar' } }, frame.contentDocument!.activeElement ?? frame.contentDocument!.body), 'the paste was not taken');
    await until('The song', () => named('button', /^From afar/));
    await until('Welcome gone', () => !openDialog());
  });
  await check('opens a song kept in this browser', async () => {
    await open({ song: testSong(), welcome: 1, settings: { view: 'split' } });
    await closeDialogs();
    await clip('notes'); await clip('take');
  });
  await check('has Paste in the Song menu, and says in a tooltip that a click opens properties', async () => {
    const song = all('button.song').filter(seen)[0];
    song.dispatchEvent(new (frame.contentWindow as Window & typeof globalThis).PointerEvent('pointerover', { bubbles: true, pointerType: 'mouse' }));
    const hint = await until('The line in the tooltip', () => all('.tip .tiphint')[0]);
    must(/for properties/.test(hint.innerText) && hint.getBoundingClientRect().bottom <= hint.closest('.tip')!.getBoundingClientRect().bottom, 'the line is not in sight');
    song.click();
    const entry = await until('Paste', () => all('.pm-list button').find(b => b.textContent!.trim().startsWith('Paste'))) as HTMLButtonElement;
    must(!entry.disabled, 'Paste is grey');
    song.click();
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
    await press(/^Close the /, '.rec-editor button');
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
  await check('makes the controls smaller, and opens menus where they belong', async () => {
    const box = (e: HTMLElement) => e.getBoundingClientRect(), head = () => box(all('.trk-head')[0]).width, was = head();
    const size = async (name: RegExp) => { await press(/^Settings$/); await press(name, '[role=dialog] label'); await closeDialogs(); };
    await size(/^70%/);
    try {
      must(Math.abs(head() / was - 0.7) < 0.02, `the heads of the tracks went from ${was} to ${head()} pixels`);
      const uneven = all('.tb-item button, .tb-item select, .tb > button').filter(e => seen(e) && !e.closest('.pm-list, .pm-sub, .tb-item.away') && Math.abs(box(e).height - 32 * 0.7) > 0.7);
      must(!uneven.length, `these are not as high as the others: ${uneven.map(e => `${e.getAttribute('aria-label') ?? e.textContent} ${box(e).height}`).join(', ')}`);
      const more = all('.trk-more').filter(seen)[0];
      more.click(); await wait(150);
      const menu = all('.modmenu')[0], last = all('button', menu).pop()!;
      must(Math.abs(box(menu).left - box(more).left) < 3 && box(menu).top >= box(more).bottom, 'the menu is not under its button');
      must(box(last).height < 32 && box(last).bottom <= box(menu).bottom + 1, 'the entries of the menu do not fit it');
      frame.contentWindow!.dispatchEvent(new (frame.contentWindow as Window & typeof globalThis).KeyboardEvent('keydown', { key: 'Escape' }));
    } finally { await size(/^100%/); }
    must(head() === was, 'the usual size did not come back');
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
  await check('gives a track another instrument from its head', async () => {
    const played = () => all('.trk-name')[0].textContent, before = played();
    await press(/^Instrument of /, '.trk-inst button');
    await press(/^Instruments by Category/, '.pm-over button');
    await press(/^Bass/, '.pm-over button');
    await press(/^Fat bass/, '.pm-over button');
    await until('The new instrument', () => played() === 'Fat bass');
    must(all('.tl-lane [data-clip]').length === 3, 'the clips did not stay');
    await press(/^Undo/);
    await until('The old instrument', () => played() === before);
    await press(/^Instrument of /, '.trk-inst button');
    await press(/^Instrument properties/, '.pm-over button');
    await until('Instrument properties', () => all('#lib-title').length === 1);
    await press(/^Close/, '.lib .close');
    await until('The dialog closed', () => !all('#lib-title').length);
  });
  await check('takes the silence out of a recording', async () => {
    const e = await clip('late'), { x, y, width } = e.getBoundingClientRect(), { MouseEvent } = frame.contentWindow as Window & typeof globalThis;
    e.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: x + 8, clientY: y + 8 }));
    await press(/^Remove silence/, '.modmenu button');
    await until('What it would take out', () => /^Takes out/.test(all('#tl-silence-about')[0]?.textContent ?? ''));
    await press(/^Remove silence/, '.modmenu button');
    await until('A shorter clip', () => all('.tl-lane [data-clip="late"]')[0].getBoundingClientRect().width < width * 0.7);
    await press(/^Undo/);
    await until('The whole clip', () => Math.abs(all('.tl-lane [data-clip="late"]')[0].getBoundingClientRect().width - width) < 1);
  });
  await check('selects a track by the background of its head', async () => {
    const names = () => all('.trk-name'), now = () => names().findIndex(n => n.getAttribute('aria-current') === 'true'), other = now() ? 0 : 1;
    const head = names()[other].closest('.trk-head')!, { PointerEvent, MouseEvent } = frame.contentWindow as Window & typeof globalThis;
    head.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, button: 0 }));
    head.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    await until('The other track', () => now() === other);
  });
  await check('gives a track another instrument in the mixer', async () => {
    await press(/^Mixer/);
    const played = () => all('.mix-strip .mix-name').filter(seen)[1].textContent, before = played();
    await press(/^Instrument of /, '.mix-strip .trk-inst button');
    await press(/^Instruments by Category/, '.pm-over button');
    await press(/^Bass/, '.pm-over button');
    await press(/^Fat bass/, '.pm-over button');
    await until('The new instrument', () => played() === 'Fat bass');
    await press(/^Undo/);
    await until('The old instrument', () => played() === before);
    await press(/^Mixer/);
  });
  await check('pastes modules copied in another browser, but leaves the paste of a field alone', async () => {
    const d = frame.contentDocument!, count = () => all('.mod').length;
    const module = { format: 'noise-kitchen-copied-modules', version: 1, copy: 'other', copied: { kind: 'modules', clip: { modules: [{ id: 'far1', type: 'vco', params: {} }], cables: [], inputs: [] } } };
    (d.activeElement as HTMLElement | null)?.blur();
    await press(/^Split$/);
    await until('The rack', () => count() > 0);
    const before = count(), field = d.body.appendChild(d.createElement('input'));
    field.focus();
    must(!paste(module, field), 'the paste of a field was taken');
    field.remove();
    must(paste(module, d.body), 'the paste was not taken');
    await until('The module pasted', () => count() === before + 1);
    await press(/^Undo/);
    await until('Undone', () => count() === before);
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
  await check('has the song and its playhead still after a reload', async () => {
    const place = () => all('.tport-now')[0]?.innerText;
    // The checks before this one played the song, so it goes to the start first
    for (const key of ['Home', 'PageUp']) all('.tl-bars')[0].dispatchEvent(new (frame.contentWindow as Window & typeof globalThis).KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));
    await until('The next bar', () => place() === '2.1');
    await wait(700);
    await load(() => frame.contentWindow!.location.reload());
    await clip('notes'); await clip('take');
    await until('The playhead where it was', () => place() === '2.1');
  });
  await check('undoes after a reload what was done before it', async () => {
    await open({ song: { ...testSong(), name: `Undone ${Date.now()}` }, welcome: 1, settings: { view: 'split' } });
    await closeDialogs();
    const mute = () => until('A mute button', () => all('.trackhead button, .tl-head button, button').filter(seen).find(b => /^Mute/.test(b.getAttribute('aria-label') ?? b.dataset.tip ?? '')));
    (await mute()).click();
    const label = () => named('button', /^Undo: /)?.getAttribute('aria-label');
    const before = await until('A step to undo', label);
    await wait(900);
    await load(() => frame.contentWindow!.location.reload());
    must(label() === before, `Undo says ${label()} and not ${before}`);
    await press(/^Undo: /);
    await until('The step to redo', () => named('button', /^Redo: /));
    must(!label(), 'there is still something to undo');
  });
  await check('moves songs saved by an older version to IndexedDB, saves another, and has both after a reload', async () => {
    const menu = () => until('The Song menu', () => all('button.inst').filter(seen)[0]).then(async b => { b.click(); await wait(150); });
    const mine = async (name: RegExp) => { await menu(); await press(/^My songs/, '.pm-list button'); await until(`The saved song ${name}`, () => named('.pm-list button, .pm-sub button', name)); await menu(); };
    await open({ song: { ...testSong(), name: 'Saved now' }, welcome: 1, settings: { view: 'split' }, songs: [{ name: 'Kept before', saved: '2026-01-01T00:00:00.000Z', song: testSong() }] });
    await closeDialogs();
    await until('The old copy gone', () => localStorage.getItem('modsynth.songs.v1') === null);
    await mine(/^Kept before/);
    await menu();
    await press(/^Song properties/, '.pm-list button');
    await press(/^Save$/, '[role=dialog] button');
    await until('That it was saved', () => /Saved “Saved now”/.test(openDialog()?.textContent ?? ''));
    await closeDialogs();
    await load(() => frame.contentWindow!.location.reload());
    await mine(/^Kept before/);
    await mine(/^Saved now/);
    must(localStorage.getItem('modsynth.songs.v1') === null, 'the list went back to localStorage');
  });
  await check('ends a processor told so right before its port is closed', async () => {
    // As DspModule ends the processor of a module that goes, which else would go on for as long as the page is open
    const ctx = new AudioContext(), code = `let runs = 0;
      registerProcessor('ending', class extends AudioWorkletProcessor { constructor() { super(); this.on = true; this.port.onmessage = () => { this.on = false; }; } process() { runs++; return this.on; } });
      registerProcessor('telling', class extends AudioWorkletProcessor { process() { this.port.postMessage(runs); return true; } });`;
    const url = URL.createObjectURL(new Blob([code], { type: 'text/javascript' }));
    try {
      await ctx.audioWorklet.addModule(url);
      const ending = new AudioWorkletNode(ctx, 'ending'), telling = new AudioWorkletNode(ctx, 'telling');
      let runs = 0;
      telling.port.onmessage = e => { runs = e.data; };
      ending.connect(ctx.destination); telling.connect(ctx.destination);
      await until('a processor that runs', () => runs > 0);
      ending.disconnect(); ending.port.postMessage('end'); ending.port.close();
      await wait(300);
      const after = runs;
      await wait(300);
      if (runs !== after) throw new Error(`it ran ${runs - after} times more`);
    } finally { URL.revokeObjectURL(url); await ctx.close(); }
  });
  await check('plays a wavetable with all voices, and goes over to others', async () => {
    await open({ song: waveSong(), welcome: 1, settings: { view: 'rack' } });
    await closeDialogs();
    await press(/^Play the song$/);
    await waveOf('.wt-view'); await waveOf('.scope');
    for (const table of [/^Vowels$/, /^Growl$/, /^Vowels$/, /^FM$/]) {
      await press(/^Wavetable: /);
      await press(table, '.pm-list button');
      await wait(400);
      await waveOf('.wt-view'); await waveOf('.scope');
    }
    await press(/^Stop the song$/);
  });
  await check('draws a wave in the editor, and takes it back', async () => {
    await press(/^Edit the wavetable$/);
    const area = await until('The wave to draw on', () => all('.wt-ed .wt-area')[0]), { x, y, width: w, height: h } = area.getBoundingClientRect(), { PointerEvent } = frame.contentWindow as Window & typeof globalThis;
    const line = () => all('.wt-ed .wt-frame.on polyline')[0]?.getAttribute('points'), before = line();
    // A pointer made here cannot be captured
    area.setPointerCapture = () => {};
    [0.2, 0.4, 0.6, 0.8].forEach((at, i) => area.dispatchEvent(new PointerEvent(i ? 'pointermove' : 'pointerdown', { bubbles: true, cancelable: true, clientX: x + at * w, clientY: y + (i % 2 ? 0.2 : 0.8) * h, buttons: 1, pointerId: 1, isPrimary: true })));
    area.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, pointerId: 1 }));
    await until('The drawn wave', () => line() !== before);
    await press(/^Undo$/, '.wt-ed button');
    await until('The wave before', () => line() === before);
    // A point dragged through many places is one step
    await press(/^Points$/, '.wt-ed button');
    const dot = (await until('A point', () => all('.wt-ed .wt-dot')[1])).getBoundingClientRect(), [px, py] = [dot.x + dot.width / 2, dot.y + dot.height / 2], area2 = all('.wt-ed .wt-area')[0];
    area2.setPointerCapture = () => {};
    const shown = () => all('.wt-ed .wt-line')[0].getAttribute('points'), whole = shown();
    for (let i = 0; i < 8; i++) {
      area2.dispatchEvent(new PointerEvent(i ? 'pointermove' : 'pointerdown', { bubbles: true, cancelable: true, clientX: px, clientY: py + (py > y + h / 2 ? -5 : 5) * i, buttons: 1, pointerId: 1, isPrimary: true, pointerType: 'mouse' }));
      await wait(60);
    }
    area2.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, pointerId: 1 }));
    must(shown() !== whole, 'the point did not move');
    await press(/^Undo$/, '.wt-ed button');
    must(shown() === whole, 'one Undo did not take the whole drag back');
    await closeDialogs();
  });
  await check('bends the wave with every warp, in unison', async () => {
    await press(/^Play the song$/);
    for (const kind of [/^Bend$/, /^Squeeze$/, /^Mirror$/, /^Sync$/, /^Steps$/]) {
      await press(kind, '.wt-warps button');
      await waveOf('.wt-view'); await waveOf('.scope');
    }
    await press(/^Stop the song$/);
  });
  await check('opens a wavetable from a file, and makes one of a recording', async () => {
    const { DataTransfer, File, DragEvent } = frame.contentWindow as Window & typeof globalThis, wave = Float32Array.from({ length: 512 * 8 }, (_, i) => Math.sin((2 * Math.PI * i) / 512) * (1 - i / 5000)), files = new DataTransfer();
    files.items.add(new File([wavOf(wave)], 'Mine.wav'));
    (await until('The picture', () => all('.wt-view')[0])).dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: files }));
    await until('The question', () => all('#wt-file')[0]);
    await press(/^Open$/);
    await until('The name of the file', () => named('button', /^Wavetable: Mine$/));
    await wait(400);
    await waveOf('.wt-view');
    await press(/^Wavetable: /);
    await press(/^From a recording/, '.pm-list button');
    await press(/^Choose a sample$/, '.wt-pick button');
    await press(/^Built in/, '.pm-list button');
    await press(/^Kalimba/, '.pm-list button, .pm-sub button');
    await until('The waves found', () => all('.wt-sound .wt-frame').length > 0);
    await press(/^Make the wavetable$/);
    await until('The table made', () => named('button', /^Wavetable: My own$/));
    await waveOf('.wt-view');
  });
  await check('tells how loud an export is, and makes it louder', async () => {
    await open({ song: waveSong(), welcome: 1, export: { seconds: 2, startStopped: true }, settings: { view: 'instrument' } });
    await closeDialogs();
    (await until('The Instrument menu', () => all('button.inst').filter(seen).pop())).click();
    await press(/^Instrument properties/, '.pm-list button');
    await press(/^Export/, '[role=tab]');
    await press(/^Export audio/);
    await press(/^Check the loudness$/);
    await until('The report', () => all('.loudrep tbody tr').length === 1, 15_000);
    must(/LUFS/.test(all('.loudrep')[0].innerText), 'no loudness was told');
    const choice = all('.exportrow select').find(e => /LUFS/.test(e.textContent!)) as HTMLSelectElement;
    choice.value = 'stream';
    choice.dispatchEvent(new (frame.contentWindow as Window & typeof globalThis).Event('change', { bubbles: true }));
    await until('The levelled file', () => /The file\s+−1[34]\.\d LUFS/.test(all('.loudrep')[0]?.innerText ?? ''), 8000);
    await closeDialogs();
  });
  await check('exports a track as a file of its own, in a ZIP file', async () => {
    const song = waveSong(), clip = { id: 'n1', start: 0, length: 4, notes: [{ start: 0, length: 3, pitch: 60, vel: 1 }] };
    await open({ song: { ...song, tracks: song.tracks.map(t => ({ ...t, clips: [clip] })) }, welcome: 1, songExport: { part: 'bars', bars: 1, tail: 0, stems: true } });
    await closeDialogs();
    // Nothing is to be downloaded
    (frame.contentWindow as Window & typeof globalThis).HTMLAnchorElement.prototype.click = () => {};
    (await until('The Song menu', () => all('button.song').filter(seen)[0])).click();
    await press(/^Song properties/, '.pm-list button');
    await press(/^Export/, '[role=tab]');
    await press(/^Export audio/);
    await press(/^Render and save$/);
    const says = await until('The file', () => all('.note[role=status]').find(seen)?.innerText, 15_000);
    must(/^Saved .*\.zip: 1 file of 2 s/.test(says), says);
  });
}

void checks().catch(e => report({ name: 'the checks themselves', problem: String(e) })).finally(() => report({ done: true }));
