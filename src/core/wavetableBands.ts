// Prepares the frames of a wavetable for playing: each once for every octave, with only the overtones that fit there, so that high notes are clean.
// The oscillator (audio/waveDsp.ts) reads what is made here. Pure rules. See decision 142.
import { Fft } from './analysis/fft';

/** The overtones a frame can have, the note itself being the first. */
export const MAX_PARTIALS = 512;

/** One wave by its overtones: how much cosine and how much sine there is of each, by its number. What is at 0 is not used. */
export interface Partials { cos: Float64Array; sin: Float64Array }

/**
 * How many overtones each octave has, the lowest first, and with how many numbers a wave is written there. Reading between numbers leaves traces of
 * the highest overtones: four numbers for the highest are enough where it is weak, as in the low octaves of most waves, and eight are elsewhere.
 */
const BANDS = Array.from({ length: Math.log2(MAX_PARTIALS) + 1 }, (_, k) => { const partials = MAX_PARTIALS / 2 ** k; return { partials, size: Math.max(512, partials * 4, Math.min(1024, partials * 8)) }; });
/** Numbers repeated from the other end of a wave, before and after it, so that reading between numbers never has to turn round. */
const BEFORE = 1, AFTER = 2;

/**
 * A wavetable ready to play. data: all frames, each with its waves for every octave; stride: from one frame to the next; at: where in a frame the
 * wave of each octave starts; size: its length; partials: the overtones in it. key: tells tables with the same sound from others.
 */
export interface PreparedTable { key: string; frames: number; stride: number; at: readonly number[]; size: readonly number[]; partials: readonly number[]; data: Float32Array }

const ffts = new Map<number, Fft>();
const fftOf = (size: number) => { let f = ffts.get(size); if (!f) ffts.set(size, (f = new Fft(size))); return f; };

/** No overtones at all: to fill in. */
export const noPartials = (): Partials => ({ cos: new Float64Array(MAX_PARTIALS + 1), sin: new Float64Array(MAX_PARTIALS + 1) });

/** The overtones of one round of a wave, whose length is a power of two. What is constant in it is left out. */
export function partialsOf(wave: ArrayLike<number>): Partials {
  const n = wave.length, fft = fftOf(n), re = new Float64Array(n), im = new Float64Array(n), out = noPartials();
  for (let i = 0; i < n; i++) re[fft.swap[i]] = wave[i];
  fft.run(re, im);
  for (let k = 1; k <= Math.min(MAX_PARTIALS, n / 2 - 1); k++) { out.cos[k] = (2 / n) * re[k]; out.sin[k] = (-2 / n) * im[k]; }
  return out;
}

/** One round of a wave with its overtones up to `partials`, written with `size` numbers. */
export function waveOf(p: Partials, size: number, partials = MAX_PARTIALS): Float64Array {
  const fft = fftOf(size), re = new Float64Array(size), im = new Float64Array(size);
  for (let k = 1; k <= Math.min(partials, size / 2 - 1); k++) { re[fft.swap[k]] = p.cos[k]; im[fft.swap[k]] = p.sin[k]; }
  fft.run(re, im);
  return re;
}

/** How loud a frame can be made to match others: its loudness is brought to RMS, but no peak goes over 1. */
const RMS = 0.5;
export function evenGain(p: Partials): number {
  const { peak, rms } = loudnessOf(p);
  return peak > 1e-6 ? Math.min(1 / peak, RMS / rms) : 0;
}
/** What keeps a frame from going over 1; 1 where it does not. */
export const peakGain = (p: Partials) => 1 / Math.max(1, peakOf(p));
/** How high a frame goes. */
export const peakOf = (p: Partials) => loudnessOf(p).peak;

function loudnessOf(p: Partials) {
  const wave = waveOf(p, BANDS[0].size);
  let peak = 0, sum = 0;
  for (const v of wave) { peak = Math.max(peak, Math.abs(v)); sum += v * v; }
  return { peak, rms: Math.sqrt(sum / wave.length) };
}

/** Where in a frame the wave of each octave starts, and how long a frame is. */
const AT: number[] = [];
let STRIDE = 0;
for (const { size } of BANDS) { AT.push(STRIDE + BEFORE); STRIDE += BEFORE + size + AFTER; }

/** Prepares one frame: its waves for every octave, made louder by gain. */
export function prepareFrame(p: Partials, gain: number): Float32Array {
  const data = new Float32Array(STRIDE);
  BANDS.forEach(({ size, partials }, k) => {
    const wave = waveOf(p, size, partials);
    for (let j = -BEFORE; j < size + AFTER; j++) data[AT[k] + j] = gain * wave[(j + size) % size];
  });
  return data;
}

/** A table of frames that are prepared. */
export function tableOf(key: string, frames: readonly Float32Array[]): PreparedTable {
  const data = new Float32Array(STRIDE * frames.length);
  frames.forEach((f, i) => data.set(f, i * STRIDE));
  return { key, frames: frames.length, stride: STRIDE, at: AT, size: BANDS.map(b => b.size), partials: BANDS.map(b => b.partials), data };
}

/** Prepares a table. even: brings all frames to the same loudness. */
export const prepareTable = (key: string, frames: readonly Partials[], even = false) => tableOf(key, frames.map(f => prepareFrame(f, even ? evenGain(f) : 1)));

/** The wave at a position from 0 to 1 along a table, as `points` numbers over one round, for pictures. steps: takes the nearest frame rather than blending two. */
export function waveAt(t: PreparedTable, position: number, points: number, steps = false): Float32Array {
  const out = new Float32Array(points), place = Math.min(1, Math.max(0, position)) * (t.frames - 1);
  const x = steps ? Math.round(place) : place, a = Math.floor(x), by = x - a, from = a * t.stride + t.at[0], next = by ? from + t.stride : from;
  for (let i = 0; i < points; i++) {
    const j = Math.floor((i / points) * t.size[0]);
    out[i] = t.data[from + j] * (1 - by) + t.data[next + j] * by;
  }
  return out;
}
