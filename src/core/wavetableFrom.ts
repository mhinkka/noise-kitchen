// Wavetables from sounds: from a recording of a voice or an instrument, whose single waves become frames, and from the files other synths use, whose
// frames stand one after another. Also writing such a file. Pure rules, run in a worker by audio/loadedTables.ts. See decision 144.
import { lookAt } from './analysis/pitch';
import { hzOf } from './analysis/scale';
import { clamp } from './params';
import { writeFrames, type WavSound } from './wavFile';
import { MAX_FRAMES, MAX_TONES, toneFrame, type Frame } from './waveFrame';
import { partialsOf, peakOf, prepareFrame, tableOf, type Partials, type PreparedTable } from './wavetableBands';

// ── From a recording ──────────────────────────────────────────────

/** A part of a recording to make frames of. x: its sound, one channel; from, to: the part, in seconds; count: how many frames. */
export interface SoundPart { x: Float32Array; rate: number; from: number; to: number; count: number }
/** What came of it. notes: the note at each frame, with decimals, as MIDI counts; clear: how much of the part has a clear note, 0 to 1. */
export interface FoundFrames { frames: Frame[]; notes: number[]; clear: number }

/** How many places are listened to for a note, how long each is, in seconds, and how sure of it one must be. */
const PLACES = 40, LOOK = 0.09, CLEAR = 0.85;
/** How many rounds of the wave one frame is taken from, and below which share of the loudest place nothing is taken: that is silence, or a breath. */
const ROUNDS = 6, QUIET = 0.05;

/** The strength of each overtone of a note around a place. Whole rounds under a bell keep each overtone apart from the others. */
function tonesAt(x: Float32Array, rate: number, at: number, hz: number): number[] {
  const size = Math.min(x.length, Math.round((ROUNDS * rate) / hz)), from = clamp(Math.round(at - size / 2), 0, x.length - size), n = Math.min(MAX_TONES, Math.floor((rate * 0.45) / hz)), out: number[] = [];
  const bell = Float64Array.from({ length: size }, (_, i) => x[from + i] * (0.5 - 0.5 * Math.cos((2 * Math.PI * (i + 0.5)) / size)));
  for (let k = 1; k <= n; k++) {
    const w = (2 * Math.PI * k * hz) / rate, c = Math.cos(w), s = Math.sin(w);
    let re = 0, im = 0, a = 1, b = 0;
    for (let i = 0; i < size; i++) { re += bell[i] * a; im += bell[i] * b; const next = a * c - b * s; b = b * c + a * s; a = next; }
    out.push(Math.hypot(re, im) / size);
  }
  return out;
}

/**
 * Frames from a recording: single waves from places spread over its part, wherever it has a clear note. Their overtones all begin together, so that
 * frames blend. Null where no note is found, as in noise, drums and chords.
 */
export function framesFromSound({ x, rate, from, to, count }: SoundPart): FoundFrames | null {
  const a = clamp(Math.round(from * rate), 0, x.length), b = clamp(Math.round(to * rate), a, x.length), size = Math.min(b - a, Math.round(LOOK * rate));
  if (size < rate * 0.02) return null;
  const starts = [...new Set(Array.from({ length: PLACES }, (_, i) => a + Math.round(((b - a - size) * i) / (PLACES - 1))))];
  const looks = starts.map(s => {
    let sum = 0;
    for (let i = s; i < s + size; i++) sum += x[i] * x[i];
    return { at: s + size / 2, loud: Math.sqrt(sum / size), look: null as ReturnType<typeof lookAt>, s };
  });
  const loudest = Math.max(...looks.map(l => l.loud));
  if (loudest < 1e-4) return null;
  const heard = looks.filter(l => l.loud >= loudest * QUIET);
  for (const l of heard) l.look = lookAt(x, rate, l.s, l.s + size);
  const good = heard.filter(l => l.look && l.look.clear >= CLEAR);
  if (!good.length || good.length < heard.length * 0.2) return null;
  const n = clamp(Math.round(count), 1, Math.min(MAX_FRAMES, good.length)), picked = Array.from({ length: n }, (_, i) => good[n > 1 ? Math.round((i * (good.length - 1)) / (n - 1)) : Math.floor(good.length / 2)]);
  return {
    clear: good.length / heard.length, notes: picked.map(p => p.look!.note),
    frames: picked.map(p => { const tones = tonesAt(x, rate, p.at, hzOf(p.look!.note)), most = Math.max(...tones); return toneFrame(tones.map(t => t / most)); }),
  };
}

// ── From and to files ─────────────────────────────────────────────

/** How long the frames of a file can be, in samples, and the most frames that are used. */
export const FRAME_SIZES = [256, 512, 1024, 2048] as const;
export const MIN_SIZE = 16, MAX_SIZE = 8192, MAX_LOADED = 256;

/** Below this share of their loudness, the halves of a stretch are the same wave twice. */
const SAME = 0.2;
/** Whether stretches of a length each hold a wave twice, nearly: then that length is more than one frame. */
function holdsTwo(x: Float32Array, size: number): boolean {
  const half = size / 2;
  let apart = 0, loud = 0;
  for (let from = 0; from + size <= x.length; from += size) for (let i = from; i < from + half; i++) { apart += (x[i] - x[i + half]) ** 2; loud += x[i] ** 2 + x[i + half] ** 2; }
  return loud > 0 && apart < loud * SAME ** 2;
}

/** How long the frames of a file are likely to be: what it says itself, or else the longest that fits exactly and does not hold the same wave twice. A short file that none fits is one wave. sure: whether it fits. */
export function guessSize(sound: Pick<WavSound, 'channels' | 'frame'>): { size: number; sure: boolean } {
  const [x] = sound.channels, n = x.length, said = sound.frame;
  if (said && said >= MIN_SIZE && said <= Math.min(n, MAX_SIZE)) return { size: said, sure: true };
  const fits = [...FRAME_SIZES].reverse().find(s => n % s === 0);
  if (fits) {
    let size: number = fits;
    while (size > FRAME_SIZES[0] && holdsTwo(x, size)) size /= 2;
    return { size, sure: true };
  }
  return n <= MAX_SIZE ? { size: Math.max(MIN_SIZE, n), sure: true } : { size: 2048, sure: false };
}

/** How many frames of a length a sound holds, and how many of them are used. */
export const framesIn = (samples: number, size: number) => ({ there: Math.floor(samples / size), used: Math.min(MAX_LOADED, Math.floor(samples / size)) });

const isPower = (n: number) => (n & (n - 1)) === 0;
/** One round written with a power of two numbers, as working out its overtones asks: a curve through those there are. */
function evenRound(x: Float32Array): Float32Array {
  const n = x.length;
  if (isPower(n)) return x;
  const size = Math.min(MAX_SIZE, 2 ** Math.ceil(Math.log2(n) + 1));
  return Float32Array.from({ length: size }, (_, i) => {
    const at = (i * n) / size, j = Math.floor(at), f = at - j, y = (k: number) => x[(j + k + n) % n], a = y(-1), b = y(0), c = y(1), d = y(2);
    return b + 0.5 * f * (c - a + f * (2 * a - 5 * b + 4 * c - d + f * (3 * (b - c) + d - a)));
  });
}

/** Prepares the frames of a file for playing. They keep how loud they are beside each other, and the loudest is as high as it can be. */
export function tableFromSamples(key: string, samples: Float32Array, size: number): PreparedTable {
  const all: Partials[] = Array.from({ length: Math.max(1, framesIn(samples.length, size).used) }, (_, i) => partialsOf(evenRound(samples.slice(i * size, (i + 1) * size))));
  const peak = Math.max(...all.map(peakOf));
  return tableOf(key, all.map(p => prepareFrame(p, peak > 1e-6 ? 1 / peak : 0)));
}

/** The overtones of the frames of a prepared table, so that they can be drawn on: no more than `most`, spread along it. */
export function partialsIn(t: PreparedTable, most = MAX_FRAMES): Partials[] {
  const n = Math.min(most, t.frames);
  return Array.from({ length: n }, (_, i) => { const from = (n > 1 ? Math.round((i * (t.frames - 1)) / (n - 1)) : 0) * t.stride + t.at[0]; return partialsOf(t.data.subarray(from, from + t.size[0])); });
}

/** A file of a table that other synths open: its frames one after another, 2048 numbers each. */
export function wavetableFile(t: PreparedTable): ArrayBuffer {
  const size = t.size[0], out = new Float32Array(size * t.frames);
  for (let i = 0; i < t.frames; i++) out.set(t.data.subarray(i * t.stride + t.at[0], i * t.stride + t.at[0] + size), i * size);
  return writeFrames(out, size);
}

/** Work for a worker: preparing a loaded table, or finding frames in a recording. */
export type WaveJob = { key: string; samples: Float32Array; size: number } | SoundPart;
export const waveWork = (j: WaveJob): PreparedTable | FoundFrames | null => ('key' in j ? tableFromSamples(j.key, j.samples, j.size) : framesFromSound(j));
