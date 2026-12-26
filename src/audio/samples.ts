// Sample storage: built-in samples are synthesized on demand; uploaded files are kept as their
// original bytes in memory and in IndexedDB, and decoded once per audio context.

import { base64ToBytes, bytesToBase64 } from '../core/base64';
import { sampleCategories } from '../core/categories';
import { C4 } from '../core/params';
import { isLoadedId, newSampleId } from '../core/sampleId';
import { tidySampleName, type SampleRow } from '../core/sampleList';
import { KeptValues } from './keptValues';

/**
 * A loaded sample as it is kept: its name, its file's bytes, the category it is in, when it was added (in milliseconds since 1970) and how long
 * it plays. Those kept by older versions have only the first two.
 */
export interface StoredSample { readonly name: string; readonly bytes: ArrayBuffer; readonly category?: string; readonly added?: number; readonly secs?: number }

/** Largest audio file accepted, in bytes. */
export const MAX_BYTES = 25 * 1024 * 1024;
const ROOT = C4; // every built-in sample is tuned to C4, so V/Oct 0 V plays it at its own speed

// ---- Built-in samples --------------------------------------------------------------

function rng(seed: number) {
  let s = seed >>> 0;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296) * 2 - 1;
}
function normalize(x: Float32Array, peak = 0.9) {
  let m = 0;
  for (const v of x) m = Math.max(m, Math.abs(v));
  if (m > 0) for (let i = 0; i < x.length; i++) x[i] *= peak / m;
  return x;
}
const TAU = Math.PI * 2;

function piano(sr: number) {
  const x = new Float32Array(Math.round(sr * 2.6)), B = 0.0004;
  for (const det of [0.9991, 1.0009]) {
    for (let n = 1; n <= 16; n++) {
      const fn = n * ROOT * det * Math.sqrt(1 + B * n * n);
      if (fn > sr / 2.3) break;
      const amp = (n === 1 ? 1 : 0.85) / n ** 1.15, dec = 0.8 + 0.42 * n, ph = n * 1.7;
      for (let i = 0; i < x.length; i++) { const t = i / sr; x[i] += amp * Math.exp(-t * dec) * Math.sin(TAU * fn * t + ph); }
    }
  }
  const r = rng(7);
  let prev = 0;
  for (let i = 0; i < sr * 0.03; i++) { const w = r(); x[i] += (w - prev) * 0.25 * Math.exp((-i / sr) * 220); prev = w; } // hammer
  for (let i = 0; i < sr * 0.002; i++) x[i] *= i / (sr * 0.002);
  return normalize(x);
}

/** Sustained "aah" choir. Every partial completes whole cycles in 2 s, so the full sample loops seamlessly. */
function vox(sr: number) {
  const dur = 2, x = new Float32Array(sr * dur);
  const formants = [[700, 1, 130], [1220, 0.5, 160], [2600, 0.28, 260], [3300, 0.12, 300]];
  for (const f0 of [261, 261.5, 262]) {
    for (let n = 1; n * f0 < 6000; n++) {
      const fh = n * f0;
      let amp = 0.08 / n;
      for (const [F, a, bw] of formants) amp += a * Math.exp(-(((fh - F) / bw) ** 2));
      const ph = (n * 2.3 + f0) % TAU;
      for (let i = 0; i < x.length; i++) x[i] += amp * Math.sin(TAU * fh * (i / sr) + ph);
    }
  }
  return normalize(x, 0.8);
}

/** One bar of drums at 120 bpm (2 s), sixteen sixteenth-note steps. */
function drums(sr: number) {
  const x = new Float32Array(sr * 2), step = 0.125, r = rng(11);
  const add = (t0: number, len: number, f: (t: number) => number) => {
    const s = Math.round(t0 * sr);
    for (let i = 0; i < len * sr && s + i < x.length; i++) x[s + i] += f(i / sr);
  };
  for (const s of [0, 3, 8, 10]) {
    let ph = 0;
    add(s * step, 0.4, t => { ph += (TAU * (45 + 115 * Math.exp(-t * 28))) / sr; return Math.sin(ph) * Math.exp(-t * 8); });
  }
  for (const s of [4, 12]) {
    let p = 0;
    add(s * step, 0.25, t => { const w = r(), hp = w - p; p = w; return 0.45 * Math.sin(TAU * 185 * t) * Math.exp(-t * 22) + 0.5 * hp * Math.exp(-t * 15); });
  }
  for (let s = 0; s < 16; s += 2) {
    const open = s === 14;
    let p1 = 0, p2 = 0;
    add(s * step, open ? 0.3 : 0.07, t => {
      const w = r(), d1 = w - p1, d2 = d1 - p2; p1 = w; p2 = d1;
      return (s % 4 === 2 ? 0.22 : 0.15) * d2 * Math.exp(-t * (open ? 11 : 65));
    });
  }
  return normalize(x);
}

function kalimba(sr: number) {
  const x = new Float32Array(Math.round(sr * 2));
  for (const [ratio, amp, dec] of [[1, 1, 2.4], [5.92, 0.32, 9], [12.3, 0.1, 20]]) {
    const f = ROOT * ratio;
    for (let i = 0; i < x.length; i++) { const t = i / sr; x[i] += amp * Math.exp(-t * dec) * Math.sin(TAU * f * t); }
  }
  for (let i = 0; i < sr * 0.0015; i++) x[i] *= i / (sr * 0.0015);
  return normalize(x);
}

const BUILTINS: Record<string, { name: string; make(sr: number): Float32Array }> = {
  'builtin:piano': { name: 'Piano', make: piano },
  'builtin:vox': { name: 'Choir aah (loops)', make: vox },
  'builtin:drums': { name: 'Drum loop, 120 bpm', make: drums },
  'builtin:kalimba': { name: 'Kalimba', make: kalimba },
};
/** Whether a sample id names a built-in sample. */
export const isBuiltin = (id: string) => id in BUILTINS;

// ---- Uploaded samples --------------------------------------------------------------

const mem = new Map<string, StoredSample>();
let storeOk = true;
const listeners = new Set<() => void>();
let snapshot: SampleRow[] | null = null;
/** Calls f whenever the list of samples changes. Returns a function that stops listening. */
export const onSamplesChanged = (f: () => void) => { listeners.add(f); return () => { listeners.delete(f); }; };
const changed = () => { snapshot = null; listeners.forEach(f => f()); };

const soundListeners = new Set<(ids: ReadonlySet<string>) => void>();
/** Calls f when the sound of samples came or went: loaded, deleted, or brought back. Returns a function that stops listening. */
export const onSampleSounds = (f: (ids: ReadonlySet<string>) => void) => { soundListeners.add(f); return () => { soundListeners.delete(f); }; };
const soundsChanged = (ids: ReadonlySet<string>) => { if (ids.size) soundListeners.forEach(f => f(ids)); };

const finite = (x: unknown) => (typeof x === 'number' && Number.isFinite(x) ? x : undefined);
/** A sample's fields without those that are not known. */
const tidyStored = (name: string, bytes: ArrayBuffer, category: unknown, added?: number, secs?: number): StoredSample => {
  const c = sampleCategories.tidy(category);
  return { name, bytes, ...(c ? { category: c } : {}), ...(added === undefined ? {} : { added }), ...(secs === undefined ? {} : { secs }) };
};
/** A sample read back from the database, or null for something else. */
function readStored(v: unknown): StoredSample | null {
  const x = v as Partial<StoredSample> | null;
  return x?.bytes ? tidyStored(String(x.name ?? 'Sample'), x.bytes, x.category, finite(x.added), finite(x.secs)) : null;
}

const kept = new KeptValues('modsynth', 'samples');
const ready: Promise<void> = (async () => {
  try {
    for (const [id, v] of await kept.all()) {
      const s = readStored(v);
      if (s) mem.set(id, s);
    }
    changed();
  } catch { storeOk = false; }
})();

/** The writes to the database, one after another, so that deleting and bringing back end as they were done. */
let writes: Promise<unknown> = Promise.resolve();
function write(fn: () => Promise<unknown>): Promise<boolean> {
  const done = writes.then(fn).then(() => true, () => false);
  writes = done;
  return done;
}

/** A loaded sample as it is kept, or undefined for a built-in or unknown one. */
export const storedSample = (id: string): StoredSample | undefined => mem.get(id);

/** The same, once the samples kept in this browser are read. */
export const loadedSample = async (id: string) => { await ready; return mem.get(id); };

/**
 * Makes loaded samples what is given, null for deleting one. They change at once here; the answer says whether the browser stored all of it.
 * One that is changed is only written if the database still has it, so that another tab's deleting it stays.
 */
export function setSamples(states: ReadonlyMap<string, StoredSample | null>): Promise<boolean> {
  const sounds = new Set<string>(), gone: string[] = [], done: Promise<boolean>[] = [];
  for (const [id, s] of states) {
    const had = mem.has(id);
    if (had !== !!s) { sounds.add(id); decoded.delete(id); }
    if (s) {
      mem.set(id, s);
      done.push(write(() => (had ? kept.replace(id, s) : kept.put(id, s))));
    } else if (mem.delete(id)) gone.push(id);
  }
  if (gone.length) done.push(write(() => kept.forget(gone)));
  changed();
  soundsChanged(sounds);
  return Promise.all(done).then(all => all.every(Boolean));
}

/** How often the lengths found out are put in the list, in milliseconds. */
const MEASURED_EVERY = 400;

async function measureAll() {
  await ready;
  let ctx: OfflineAudioContext | undefined, last = performance.now();
  const found = new Map<string, number>();
  const put = async () => {
    // Meanwhile one may have been renamed, or deleted
    const now = [...found].flatMap(([id, secs]): [string, StoredSample][] => { const s = mem.get(id); return s ? [[id, { ...s, secs }]] : []; });
    found.clear();
    last = performance.now();
    if (now.length) await setSamples(new Map(now));
  };
  for (const [id, s] of [...mem]) {
    if (s.secs !== undefined) continue;
    ctx ??= new OfflineAudioContext(1, 1, 44100);
    const b = await ctx.decodeAudioData(s.bytes.slice(0)).catch(() => null);
    if (b) found.set(id, b.duration);
    if (performance.now() - last > MEASURED_EVERY) await put();
  }
  await put();
}
let measuring: Promise<void> | undefined;
/** Finds out how long the samples play that were kept before that was noted. Asked again meanwhile, it goes on as it was. */
export const measureSamples = () => (measuring ??= measureAll().finally(() => { measuring = undefined; }));

/** Display name of a sample, or undefined if it is unknown. */
export function sampleName(id: string) { return BUILTINS[id]?.name ?? mem.get(id)?.name; }
/** Every sample: built-ins first, then loaded files. The same array is returned until the list changes. */
export function listSamples(): SampleRow[] {
  return (snapshot ??= [
    ...Object.entries(BUILTINS).map(([id, b]) => ({ id, name: b.name, builtin: true })),
    ...[...mem].map(([id, { bytes, ...s }]) => ({ id, ...s, size: bytes.byteLength, builtin: false })),
  ]);
}
/** Whether loaded files can be kept in this browser (IndexedDB works). */
export const storageWorks = () => storeOk;

const decoded = new Map<string, Promise<AudioBuffer | null>>();

/** The decoded audio of a sample, or null if it is unknown or cannot be decoded. Decodes once per context. */
export function getBuffer(ctx: BaseAudioContext, id: string): Promise<AudioBuffer | null> {
  let p = decoded.get(id);
  if (!p) {
    p = (async () => {
      const b = BUILTINS[id];
      if (b) {
        const data = b.make(ctx.sampleRate);
        const buf = new AudioBuffer({ length: data.length, sampleRate: ctx.sampleRate });
        buf.copyToChannel(data, 0);
        return buf;
      }
      await ready;
      const s = mem.get(id);
      if (!s) return null;
      try { return await ctx.decodeAudioData(s.bytes.slice(0)); } catch { return null; }
    })();
    decoded.set(id, p);
    p.then(b => { if (!b) decoded.delete(id); }); // let a later import of the same id try again
  }
  return p;
}

/** Stores an uploaded audio file after checking that the browser can decode it. id: the one it has in a file, else it gets a new one. Returns its id. */
export async function addSample(ctx: BaseAudioContext, name: string, bytes: ArrayBuffer, { id = newSampleId(), category }: { id?: string; category?: string } = {}) {
  if (bytes.byteLength > MAX_BYTES) throw new Error(`That file is ${(bytes.byteLength / 1048576).toFixed(1)} MB; the limit is 25 MB.`);
  let buf: AudioBuffer;
  try { buf = await ctx.decodeAudioData(bytes.slice(0)); } catch { throw new Error(`“${name}” is not an audio format this browser can play. Try WAV, MP3, OGG or FLAC.`); }
  const s = tidyStored(tidySampleName(name.replace(/\.[^.]+$/, '')) || 'Sample', bytes, category, Date.now(), buf.duration);
  mem.set(id, s);
  decoded.set(id, Promise.resolve(buf));
  const saved = await write(() => kept.put(id, s));
  if (!saved) storeOk = false;
  changed();
  soundsChanged(new Set([id]));
  return { id, saved };
}

// ---- Embedding samples in instrument files -----------------------------------------

/** Loaded samples as they are stored inside an instrument file: name, base64 bytes and category, by id. */
export type EmbeddedSamples = Record<string, { name: string; data: string; category?: string }>;

/** A sample as it is stored inside a file. */
export const embedded = (s: StoredSample): EmbeddedSamples[string] => ({ name: s.name, data: bytesToBase64(new Uint8Array(s.bytes)), ...(s.category ? { category: s.category } : {}) });

/** The loaded samples with the given ids, ready to embed in an instrument file. */
export async function exportSamples(ids: string[]): Promise<EmbeddedSamples> {
  await ready;
  const out: EmbeddedSamples = {};
  for (const id of ids) { const s = mem.get(id); if (s) out[id] = embedded(s); }
  return out;
}

/** Adds samples embedded in an instrument file to this browser, skipping malformed entries. Those that are here already stay as they are. */
export async function importSamples(ctx: BaseAudioContext, rec: unknown) {
  if (!rec || typeof rec !== 'object') return 0;
  await ready;
  let n = 0;
  for (const [id, v] of Object.entries(rec as EmbeddedSamples)) {
    if (!isLoadedId(id) || mem.has(id) || typeof v?.data !== 'string') continue;
    try { await addSample(ctx, String(v.name ?? 'Sample'), base64ToBytes(v.data).buffer as ArrayBuffer, { id, category: sampleCategories.tidy(v.category) }); n++; } catch { /* skip unreadable sample */ }
  }
  return n;
}
