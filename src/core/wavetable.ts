// What a WAVE module plays: its wavetable, a row of single waves (frames) that Position goes along. It is kept in ModuleState.wave. Pure rules;
// the tables that come with the app are in wavetables/, drawn frames in waveFrame.ts, and wavetableBands.ts prepares either for playing.
// See decisions 142 and 143.
import { isLoadedId } from './sampleId';
import { textHash } from './textHash';
import { framePartials, frameOfPartials, MAX_FRAMES, sanitizeFrame, type Frame } from './waveFrame';
import { BUILTIN_TABLES, type BuiltinTable } from './wavetables/builtin';
import { evenGain, peakGain, prepareFrame, prepareTable, tableOf, type Partials, type PreparedTable } from './wavetableBands';
import { MAX_SIZE, MIN_SIZE, partialsIn } from './wavetableFrom';

/** A wavetable that was drawn. raw: its frames are as loud as they were drawn; without it they are brought to one loudness. */
export interface DrawnWave { frames: readonly Frame[]; raw?: true }
/** A wavetable from a file. sample: the sample it is kept as; size: how long each frame in it is, in samples. */
export interface LoadedWave { sample: string; size: number }
/** A wavetable. built: the id of one that comes with the app. */
export type Wave = { built: string } | DrawnWave | LoadedWave;

/** What a WAVE plays before anything is chosen. */
export const DEFAULT_WAVE: Wave = { built: BUILTIN_TABLES[0].id };

/** Whether a wavetable is the user's own. */
export const isDrawn = (w: Wave | undefined): w is DrawnWave => !!w && 'frames' in w;

/** Whether a wavetable is from a file. */
export const isLoaded = (w: Wave | undefined): w is LoadedWave => !!w && 'sample' in w;

/** The table of the app that is meant; the first where there is none of that id. */
export const builtinTable = (w: Wave | undefined): BuiltinTable => BUILTIN_TABLES.find(t => w && 'built' in w && t.id === w.built) ?? BUILTIN_TABLES[0];

/** What a wavetable is called. nameOf: the name of a sample; without it, or for one that is not there, a table from a file has none. */
export const waveName = (w: Wave | undefined, nameOf?: (sample: string) => string | undefined) =>
  (isDrawn(w) ? 'My own' : isLoaded(w) ? nameOf?.(w.sample) ?? 'Missing wavetable' : builtinTable(w).name);

/** The table of the app with an id or a name (case ignored). */
export const tableNamed = (key: string) => { const k = key.trim().toLowerCase(); return BUILTIN_TABLES.find(t => t.id === k || t.name.toLowerCase() === k); };

/** A wavetable as an instrument keeps it: undefined where it is what a WAVE plays anyway. */
export const keptWave = (w: Wave): Wave | undefined => (isDrawn(w) || isLoaded(w) || builtinTable(w) !== BUILTIN_TABLES[0] ? w : undefined);

/** What is read back from storage, a file or a link, checked; undefined where it is what a WAVE plays anyway, or nothing known here. */
export function sanitizeWave(x: unknown): Wave | undefined {
  const { built, frames, raw, sample, size } = (x ?? {}) as Record<string, unknown>;
  if (Array.isArray(frames)) {
    const good = frames.slice(0, MAX_FRAMES).flatMap(f => sanitizeFrame(f) ?? []);
    return good.length ? { frames: good, ...(raw === true ? { raw } : {}) } : undefined;
  }
  if (typeof sample === 'string' && isLoadedId(sample)) {
    return typeof size === 'number' && Number.isInteger(size) && size >= MIN_SIZE && size <= MAX_SIZE ? { sample, size } : undefined;
  }
  return typeof built === 'string' && BUILTIN_TABLES.some(t => t.id === built) ? keptWave({ built }) : undefined;
}

/** Overtones as frames that can be changed: as many as a drawn table has, spread along those given. */
function framesSpread(all: readonly Partials[]): Frame[] {
  const n = Math.min(MAX_FRAMES, all.length);
  return Array.from({ length: n }, (_, i) => frameOfPartials(all[n > 1 ? Math.round((i * (all.length - 1)) / (n - 1)) : 0]));
}
/** A table of the app as frames that can be changed. */
export const framesOf = (t: BuiltinTable) => framesSpread(t.frames());
/** A table from a file as frames that can be changed. */
export const framesOfTable = (t: PreparedTable) => framesSpread(partialsIn(t));

const keys = new WeakMap<DrawnWave, string>();

/** Tells wavetables with the same sound from others. */
export function waveKey(w: Wave | undefined): string {
  if (isLoaded(w)) return `file:${w.size}:${w.sample}`;
  if (!isDrawn(w)) return `built:${builtinTable(w).id}`;
  let key = keys.get(w);
  if (!key) keys.set(w, (key = `drawn:${textHash(JSON.stringify([w.raw ?? false, w.frames]))}`));
  return key;
}

/** Tables prepared already. Those of the app are few and small, so they are kept; a drawn one goes with what it was made of. */
const prepared = new Map<string, PreparedTable>(), drawn = new WeakMap<DrawnWave, PreparedTable>();
/** The frames prepared already, evenly loud and as drawn: while one is changed the others stay. */
const ready = { even: new WeakMap<Frame, Float32Array>(), raw: new WeakMap<Frame, Float32Array>() };

function readyFrame(f: Frame, raw: boolean): Float32Array {
  const there = raw ? ready.raw : ready.even;
  let data = there.get(f);
  if (!data) {
    const p = framePartials(f);
    // Points are as high as they were drawn. Overtones added up may go over the top, so they are held to it
    there.set(f, (data = prepareFrame(p, !raw ? evenGain(p) : 'tones' in f ? peakGain(p) : 1)));
  }
  return data;
}

/** A wavetable of the app or a drawn one, ready to play, made when it is first asked for. Those from files are in audio/loadedTables.ts. */
export function preparedWave(w: Exclude<Wave, LoadedWave> | undefined): PreparedTable {
  const key = waveKey(w);
  if (isDrawn(w)) {
    let t = drawn.get(w);
    if (!t) drawn.set(w, (t = tableOf(key, w.frames.map(f => readyFrame(f, !!w.raw)))));
    return t;
  }
  let t = prepared.get(key);
  if (!t) prepared.set(key, (t = prepareTable(key, builtinTable(w).frames(), true)));
  return t;
}
