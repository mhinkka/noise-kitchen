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
    await until('The new instrument', () => played()!.startsWith('Fat bass'));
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
  await check('lets no text on buttons be selected, but that in fields', async () => {
    const styles = (e: Element) => frame.contentWindow!.getComputedStyle(e).userSelect, wrong = all('button,label,select').filter(e => styles(e) !== 'none');
    must(!wrong.length, `these can be selected: ${wrong.slice(0, 5).map(e => e.textContent).join(', ')}`);
    const fields = all('input:not([type=range],[type=checkbox],[type=radio],[type=color],[type=file]),textarea').filter(e => styles(e) !== 'text');
    must(!fields.length, `the text of these fields cannot be selected: ${fields.map(e => e.outerHTML.slice(0, 120)).join(' ')}`);
    const doc = frame.contentDocument!, range = doc.getSelection()!;
    range.selectAllChildren(all('.bar, .tools, header')[0] ?? doc.body);
    const marked = range.toString(), word = all('button').filter(seen).map(b => b.textContent!.trim()).find(t => t.length > 3 && marked.includes(t));
    range.removeAllRanges();
    must(!word, `“${word}” of a button is in the selection`);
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
  await check('selects notes with a rectangle, plays from the mouse with Space, also in a loop, has a menu for the chosen beats, keeps the selection over a reload, and shares the loop between clips', async () => {
    const song = testSong(), [one, two] = song.tracks, other = { id: 'other', kind: 'notes', start: 0, length: 16, notes: Array.from({ length: 16 }, (_, start) => ({ pitch: 36, start, length: 0.9, vel: 1 })) };
    await open({ song: { ...song, tracks: [one, two, { ...one, id: 't3', clips: [other] }] }, welcome: 1, settings: { view: 'split' } });
    await closeDialogs();
    await openClip('notes');
    const notes = () => all('.roll .rn'), picked = () => all('.roll .rn.sel').length, app = () => frame.contentWindow as Window & typeof globalThis;
    await until('The notes', () => notes().length > 8);
    await wait(300);
    const point = (type: string, on: Element, x: number, y: number) => on.dispatchEvent(new (app().PointerEvent)(type, { bubbles: true, cancelable: true, isPrimary: true, pointerId: 1, pointerType: 'mouse', button: type === 'pointermove' ? -1 : 0, clientX: x, clientY: y }));
    const drag = async (on: Element, a: [number, number], b: [number, number]) => { point('pointerdown', on, ...a); for (const k of [0.5, 1]) point('pointermove', on, a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k); await wait(50); point('pointerup', on, ...b); await wait(150); };
    // From the second note, which is not selected, to the fourth: none is moved, and all three rows are taken in
    await press(/^Select$/, '.roll button');
    const had = notes().map(n => n.style.left + n.style.top).join(), box = (i: number) => notes()[i].getBoundingClientRect(), [first, last] = [box(1), box(3)];
    await drag(notes()[1], [first.left + 4, Math.max(...[1, 2, 3].map(i => box(i).bottom)) - 3], [last.left + 4, Math.min(...[1, 2, 3].map(i => box(i).top)) + 3]);
    must(notes().map(n => n.style.left + n.style.top).join() === had, 'the rectangle moved or wrote notes');
    must(picked() === 3, `${picked()} notes are selected and not 3`);
    // The bar numbers choose what the roll plays
    const ruler = all('.roll-bars')[0], r = ruler.getBoundingClientRect(), { scrollTop } = all('.roll-scroll')[0];
    await drag(ruler, [first.left + 2, r.top + r.height / 2], [last.left + 2, r.top + r.height / 2]);
    must(all('.roll-scroll')[0].scrollTop === scrollTop, 'choosing beats scrolled the notes up or down');
    const part = () => all('.roll-part')[0]?.getBoundingClientRect(), chose = await until('The chosen beats', part), y = r.top + r.height / 2;
    await press(/^Undo: Chose /);
    must(!part(), 'Undo left the beats chosen');
    await press(/^Redo: Chose /);
    must(part()?.width === chose.width, 'Redo did not choose them again');
    // Its ends, taken a little outside them: the other one stays
    await drag(ruler, [chose.right + 6, y], [chose.right + 60, y]);
    const wider = part();
    must(wider.left === chose.left && wider.right > chose.right, 'dragging the right end moved the left one');
    await drag(ruler, [chose.left - 6, y], [chose.left - 45, y]);
    must(part().right === wider.right && part().left < chose.left, 'dragging the left end moved the right one');
    for (let i = 0; i < 2; i++) await press(/^Undo: Chose /);
    const range = all('.roll-part')[0].style.width;
    // Space, with the button still in focus as after a click
    const x = box(6).left + 3, grid = all('.roll-grid')[0];
    all('.roll button').find(b => b.textContent === 'Select')!.focus({ focusVisible: false } as FocusOptions);
    point('pointermove', grid, x, box(6).top + 3);
    const space = () => { const e = new (app().KeyboardEvent)('keydown', { key: ' ', code: 'Space', bubbles: true, cancelable: true }); frame.contentDocument!.activeElement!.dispatchEvent(e); };
    space();
    await until('The seventh note', () => /^2\.[34]/.test(place()));
    space();
    await until('The song to stop', () => named('button', /^Play the song$/));
    // With the loop on, which is one with that of the toolbar, from inside the chosen beats: it goes on past their end only by going round
    const loops = () => [named('button', /^Loop$/), named('button', /^Loop the notes$/)].map(b => b?.getAttribute('aria-pressed')).join();
    must(loops() === 'false,false' && all('.tl-span.off').length === 1, 'choosing beats switched the loop on, or did not mark it on the tracks');
    await press(/^Loop the notes$/);
    must(loops() === 'true,true' && !all('.off:is(.tl-span,.roll-part)').length, 'the two Loop buttons do not go together');
    point('pointermove', grid, box(2).left + 3, box(2).top + 3);
    space();
    const heard = new Set<string>();
    for (let i = 0; i < 50; i++) { await wait(50); heard.add(place()); }
    must(heard.has('1.2') && heard.has('1.3') && !heard.has('2.1'), `the loop played ${[...heard].join(', ')}`);
    // Other beats, chosen while it goes round: it goes on in those
    await drag(ruler, [box(0).left + 2, y], [box(0).left + 12, y]);
    await wait(300);
    const then = new Set<string>();
    for (let i = 0; i < 20; i++) { await wait(50); then.add(place()); }
    must([...then].join() === '1.1', `after choosing the first beat the loop played ${[...then].join(', ')}`);
    await press(/^Undo: Chose /);
    space();
    await until('The song to stop again', () => named('button', /^Play the song$/));
    // The menu of the chosen beats
    const inMenu = async (name: RegExp) => { ruler.dispatchEvent(new (app().MouseEvent)('contextmenu', { bubbles: true, cancelable: true, clientX: first.left + 6, clientY: r.top + r.height / 2 })); await press(name, '.modmenu button'); };
    const count = notes().length;
    await inMenu(/^Cut/);
    must(notes().length < count, 'Cut left the notes');
    await inMenu(/^Paste here/);
    await until('The pasted notes', () => notes().length === count);
    // The keys do the same for the selected notes, and Ctrl+C also for those in the chosen beats
    const key = async (k: string, ctrlKey = false) => { all('.roll')[0].querySelector<HTMLElement>('.roll-scroll')!.dispatchEvent(new (app().KeyboardEvent)('keydown', { key: k, ctrlKey, bubbles: true, cancelable: true })); await wait(100); };
    await drag(ruler, [chose.right - 2, y], [chose.right - 40, y]);
    await press(/^Undo: Chose /);
    must(!picked(), 'choosing beats left notes selected');
    // A click on the chosen beats leaves all as it is, and a double-click selects their notes
    const middle: [number, number] = [part().left + part().width / 2, y];
    const twice = async () => { ruler.dispatchEvent(new (app().MouseEvent)('dblclick', { bubbles: true, cancelable: true, clientX: middle[0], clientY: y })); await wait(100); };
    await drag(ruler, middle, middle);
    must(!picked() && part()?.width === chose.width, 'a click on the chosen beats selected notes or let go of the beats');
    await twice();
    must(picked() > 0 && part()?.width === chose.width, 'a double-click on the chosen beats did not select their notes');
    await twice();
    must(!picked() && part()?.width === chose.width, 'a second double-click did not let go of the notes');
    await twice();
    // A drag of them moves the selected notes along, as one step, and without any only the beats
    await twice();
    const still = notes().map(n => n.style.left).join(), was0 = part().left;
    await drag(ruler, middle, [middle[0] + (box(1).left - box(0).left), y]);
    must(part().left - was0 > 5 && notes().map(n => n.style.left).join() === still && !picked(), 'the chosen beats took notes along that were not selected');
    await press(/^Undo: Moved the chosen beats/);
    await twice();
    const lefts = () => all('.roll .rn.sel').map(n => n.getBoundingClientRect().left).sort((a, b) => a - b), at0 = part().left, from0 = lefts(), all0 = notes().length;
    const to: [number, number] = [middle[0] + (box(1).left - box(0).left), y];
    point('pointerdown', ruler, ...middle);
    point('pointermove', ruler, middle[0] + 9, y);
    point('pointermove', ruler, ...to);
    await wait(100);
    const during = picked();
    point('pointerup', ruler, ...to);
    await wait(100);
    const by = part().left - at0;
    must(during === from0.length, 'the notes looked unselected while they were dragged along');
    must(by > 5 && Math.abs(part().width - chose.width) < 0.5, `the chosen beats moved by ${by} pixels`);
    must(lefts().length === from0.length && lefts().every((x, i) => Math.abs(x - from0[i] - by) < 1) && notes().length === all0, 'their notes did not move along');
    await press(/^Undo: Moved/);
    must(Math.abs(part().left - at0) < 0.5, 'Undo did not bring the chosen beats back');
    if (picked() !== from0.length) await twice();
    must(lefts().join() === from0.join(), 'Undo did not bring their notes back');
    await key('Escape');
    must(!picked() && all('.roll').length > 0, 'Esc did not let go of the notes');
    await key('c', true);
    await key('Delete');
    await key('x', true);
    must(notes().length === count, 'Delete or Ctrl+X took notes that were not selected');
    await twice();
    await key('Delete');
    must(notes().length < count, 'Delete left the selected notes');
    await key('v', true);
    await until('The notes pasted by the key', () => notes().length === count);
    if (!picked()) await twice();
    await key('x', true);
    must(notes().length < count, 'Ctrl+X left the pasted notes');
    await key('v', true);
    await until('The cut notes, pasted by the key', () => notes().length === count);
    // The menu of the notes pastes where it was opened, outside the chosen beats
    await wait(100);
    const free = box(count - 1), at = { bubbles: true, cancelable: true, clientX: free.right - 3, clientY: box(0).top - 60 };
    all('.roll-grid')[0].dispatchEvent(new (app().MouseEvent)('contextmenu', at));
    await press(/^Paste here/, '.modmenu button');
    await until('Notes pasted at the mouse', () => notes().length > count);
    await press(/^Undo: Pasted/);
    await until('Them gone again', () => notes().length === count);
    // So does the menu of the bar numbers, beside the chosen beats
    ruler.dispatchEvent(new (app().MouseEvent)('contextmenu', { ...at, clientY: y }));
    await press(/^Paste here/, '.modmenu button');
    await until('Notes pasted from the bar numbers', () => notes().length > count);
    await press(/^Undo: Pasted/);
    await until('Those gone again', () => notes().length === count);
    await inMenu(/^Select the notes/);
    const chosen = picked();
    await until('The song to stop', () => named('button', /^Play the song$/));
    await load(() => frame.contentWindow!.location.reload());
    await until('The notes again', () => notes().length > 8);
    must(chosen > 0, 'Select in the menu selected nothing');
    await until('The selected notes', () => picked() === chosen);
    must(all('.roll-part')[0]?.style.width === range, 'the chosen beats are gone');
    // Another instrument shows the same beats, and nothing was cut, pasted or removed in it
    await openClip('other');
    await until('The notes of the other clip', () => notes().length === 16);
    must(all('.roll-part')[0]?.style.width === range, 'the other clip does not show the loop');
  });
  await check('has the playhead in the loop, and goes on from there', async () => {
    await open({ song: { ...testSong(), loop: { start: 8, end: 12 } }, welcome: 1, settings: { view: 'tracks' } });
    await closeDialogs();
    await until('The playhead at the start of the loop', () => place() === '3.1');
    await press(/^Play the song$/);
    await until('The song in its loop', () => /^3\./.test(place()));
    await press(/^Stop the song$/);
  });
  await check('pastes clips one after another without a gap or overlap, and exactly at the line of the mouse', async () => {
    const song = testSong();
    const [take] = song.tracks[1].clips, tracks = [song.tracks[0], { ...song.tracks[1], clips: [{ ...take, start: 24, length: 4.1 }] }];
    await open({ song: { ...song, tracks }, welcome: 1, settings: { view: 'tracks' } });
    await closeDialogs();
    const clip = await until('The recording', () => all('.tl-clip.tl-audio')[0]), app = frame.contentWindow as Window & typeof globalThis;
    const point = (type: string, on: Element, x: number, y: number) => on.dispatchEvent(new app.PointerEvent(type, { bubbles: true, cancelable: true, isPrimary: true, pointerId: 1, pointerType: 'mouse', button: type === 'pointermove' ? -1 : 0, clientX: x, clientY: y }));
    const ctrl = (k: string) => frame.contentDocument!.activeElement!.dispatchEvent(new app.KeyboardEvent('keydown', { key: k, ctrlKey: true, bubbles: true, cancelable: true }));
    const placed = () => all('.tl-clip.tl-audio').map(c => c.getBoundingClientRect()).sort((a, b) => a.left - b.left), at = clip.getBoundingClientRect(), y = at.top + at.height / 2;
    for (const type of ['pointerdown', 'pointerup']) point(type, clip, at.left + 9, y);
    clip.focus();
    await wait(100);
    ctrl('c');
    // Away from the lanes: at the playhead, which moves on to the end of what was pasted
    point('pointermove', frame.contentDocument!.body, 1, 1);
    for (const n of [2, 3]) { ctrl('v'); await until('A pasted clip', () => placed().length === n); await wait(100); }
    const [a, b] = placed();
    must(Math.abs(b.left - a.right) < 0.5, `the second clip starts ${(b.left - a.right).toFixed(2)} pixels from the end of the first`);
    // Below the last track, where the line shows too: at the line, and the next one right after it
    const scroll = all('.tl-scroll')[0].getBoundingClientRect(), body = all('.tl-body')[0];
    point('pointermove', body, b.right + 33, scroll.bottom - 24);
    must(!frame.contentDocument!.elementFromPoint(b.right + 33, scroll.bottom - 24)?.closest('.tl-lane'), 'there is no place below the tracks to try');
    const below = (await until('The line below the tracks', () => all('.tl-cursor')[0])).getBoundingClientRect().left;
    for (const n of [4, 5]) { clip.focus(); ctrl('v'); await until('A clip pasted from below the tracks', () => placed().length === n); await wait(100); }
    const [, , c, d] = placed();
    must(Math.abs(c.left - below) < 1.5, `from below the tracks the clip starts ${(c.left - below).toFixed(2)} pixels from the line`);
    must(Math.abs(d.left - c.right) < 0.5, `from below the tracks the next clip starts ${(d.left - c.right).toFixed(2)} pixels from the end of the one before`);
    for (let i = 0; i < 2; i++) await press(/^Undo: Pasted/);
    // The mouse at both sides of the line, as that is at the nearest step of the grid
    const lane = clip.closest('.tl-lane')!, wrong: string[] = [], sides = new Set<number>();
    for (let i = 0; i < 14; i++) {
      const x = b.right + 20 + i * 3;
      clip.focus(); // Undo took the clip away that had the keyboard
      point('pointermove', lane, x, y);
      await wait(30);
      const line = all('.tl-cursor')[0].getBoundingClientRect().left, menu = i % 2 > 0;
      sides.add(Math.sign(Math.round(x - line)));
      if (menu) {
        lane.dispatchEvent(new app.MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: x, clientY: y }));
        await press(/^Paste here/, '.modmenu button');
      } else ctrl('v');
      await until(`The clip pasted with the ${menu ? 'menu' : 'key'}, the mouse ${(x - line).toFixed(1)} from the line,`, () => placed().length === 4);
      const off = placed()[2].left - line;
      if (Math.abs(off) > 1.5) wrong.push(`${menu ? 'menu' : 'key'}, mouse at ${(x - line).toFixed(1)}: ${off.toFixed(1)}`);
      await press(/^Undo: Pasted/);
      await until('It gone again', () => placed().length === 3);
    }
    must(sides.has(-1) && sides.has(1), 'the mouse was not at both sides of the line');
    must(!wrong.length, `clips do not start at the line: ${wrong.join('; ')}`);
  });
  await check('takes the notes past its end out of a clip made shorter, and brings them back with Undo', async () => {
    await open({ song: testSong(), welcome: 1, settings: { view: 'split' } });
    await closeDialogs();
    await openClip('notes');
    const notes = () => all('.roll .rn').length, had = await until('The notes', () => notes());
    const clip = all('[data-clip=notes]')[0], app = frame.contentWindow as Window & typeof globalThis;
    clip.focus();
    clip.dispatchEvent(new app.KeyboardEvent('keydown', { key: 'ArrowLeft', shiftKey: true, bubbles: true, cancelable: true }));
    await until('The last notes to go', () => notes() < had);
    await press(/^Undo: Resized/);
    await until('The notes again', () => notes() === had);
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
  await check('keeps the screen on for a song presented, and hides the toolbar of the full screen while nobody does anything', async () => {
    await open({ song: waveSong(), welcome: 1, settings: { present: true } });
    await closeDialogs();
    const w = frame.contentWindow as Window & typeof globalThis, lock = w.navigator.wakeLock, ask = lock.request.bind(lock), held: WakeLockSentinel[] = [];
    lock.request = async type => { const l = await ask(type); held.push(l); return l; };
    await press(/^Full screen$/, '.ly-bar button');
    await press(/^Play$/, '.ly-bar button');
    await until('The hold on the screen', () => held.length === 1 && !held[0].released);
    const bar = () => w.getComputedStyle(all('.ly-bar')[0]).visibility;
    must(bar() === 'visible', 'the toolbar hid at once');
    await until('The hidden toolbar', () => bar() === 'hidden');
    all('.ly-stage')[0].dispatchEvent(new w.PointerEvent('pointermove', { bubbles: true, screenX: 40, screenY: 300, pointerType: 'mouse' }));
    await until('The toolbar', () => bar() === 'visible', 200);
    all('.ly-bar')[0].dispatchEvent(new w.PointerEvent('pointermove', { bubbles: true, screenX: 40, screenY: 10, pointerType: 'mouse' }));
    await wait(3800);
    must(bar() === 'visible', 'the toolbar hid under the mouse');
    await press(/^Leave full screen$/, '.ly-bar button');
    must(!held[0].released, 'the screen was let go while the song plays');
    await press(/^Close Present$/);
    await until('The end of the hold', () => held[0].released);
    await press(/^Stop/).catch(() => {});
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
  await check('has the first hit of a sample on a drum in an exported file', async () => {
    const kit = { id: 'k', type: 'kit', params: {}, kit: { 36: { sample: 'builtin:kalimba' } } }, out = { id: 'a', type: 'audio', params: {} };
    const cable = { id: '1', color: '#f00', from: { m: 'k', p: 'l' }, to: { m: 'a', p: 'l' } }, notes = [{ start: 0, length: 0.25, pitch: 36, vel: 1 }];
    await open({ song: { bpm: 120, tracks: [{ id: 't1', vol: 1, instrument: { modules: [kit, out], cables: [cable] }, clips: [{ kind: 'notes', id: 'n1', start: 0, length: 4, notes }] }] }, welcome: 1, rec: { format: 'wav16' }, songExport: { part: 'bars', bars: 1, tail: 0 } });
    await closeDialogs();
    const w = frame.contentWindow as Window & typeof globalThis, make = w.URL.createObjectURL.bind(w.URL), files: Blob[] = [];
    w.HTMLAnchorElement.prototype.click = () => {};
    w.URL.createObjectURL = (b: Blob) => { files.push(b); return make(b); };
    (await until('The Song menu', () => all('button.song').filter(seen)[0])).click();
    await press(/^Song properties/, '.pm-list button');
    await press(/^Export/, '[role=tab]');
    await press(/^Export audio/);
    await press(/^Render and save$/);
    const file = await until('The file', () => files.find(f => f.type === 'audio/wav'), 15_000).catch(() => { throw new Error(`no file: ${files.map(f => f.type)} ${all('.note[role=status]').map(e => e.innerText)} ${all('.exportrow').map(e => e.innerText)}`); });
    const buffer = await new OfflineAudioContext(1, 1, 44100).decodeAudioData(await file.arrayBuffer()), x = buffer.getChannelData(0);
    const loudest = (from: number, to: number) => x.subarray(Math.round(from * buffer.sampleRate), Math.round(to * buffer.sampleRate)).reduce((m, v) => Math.max(m, Math.abs(v)), 0);
    must(loudest(0, 0.03) > 0.05, `the first hit is missing: ${loudest(0, 0.03)}`);
    // The kalimba rings for longer than the drum it is in place of
    must(loudest(0.9, 1) > 0.05 * loudest(0, 0.1), `the drum had its own sound: ${loudest(0.9, 1)}`);
  });
  await check('records an instrument for a drum of KIT, and calls the drum by it', async () => {
    await open({ song: { bpm: 120, tracks: [{ id: 't1', vol: 1, clips: [], instrument: { modules: [{ id: 'k', type: 'kit', params: {} }, { id: 'a', type: 'audio', params: {} }], cables: [] } }] }, welcome: 1, settings: { view: 'instrument' } });
    await closeDialogs();
    await press(/^Drum sounds$/);
    await press(/^What Cowbell plays/);
    await press(/^An instrument/, '.pm-over button');
    await press(/^Drums & percussion/, '.pm-over button');
    await press(/^Kick drum/, '.pm-over button');
    await until('The drum made', () => named('button', /^What Cowbell plays: Kick drum C2$/), 10_000);
    await until('Its pad', () => all('.kitpads button').find(e => /Kick drum C2/.test(e.innerText)));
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
