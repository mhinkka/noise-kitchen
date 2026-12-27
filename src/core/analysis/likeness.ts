// How alike two sounds are, as one number with its reasons: the strength of each band of the ear over time, how even the sound is, and its attack, after
// bringing both to the same level. For telling whether an instrument comes nearer to a recorded sound with each change of its knobs. See decision 158.
import { nearestSize, Spectrum } from './fft';
import { timeText } from './words';

/** The bands: a third of an octave each, about as wide as the ear's, from 40 Hz up to 16 kHz. */
const LOWEST = 40, PER_OCTAVE = 3, BANDS = 26;
/** The moments a note is compared at, in seconds from its start: close together at first, where the ear is sharpest. */
const MOMENTS = [0, 0.01, 0.02, 0.035, 0.05, 0.075, 0.1, 0.15, 0.2, 0.3, 0.4, 0.55, 0.7, 0.9, 1.15, 1.5, 2, 2.6, 3.3, 4];
/** The length of one look, in seconds, and how many there are over a passage at most. */
const LOOK = 0.046, MOST_LOOKS = 400;
/** What lies this far below the loudest does not count, in dB, and the most that a difference counts. */
const DEEP = 60, MOST = 30;
/** A sound begins, and has ended, where its level is this share of its peak. */
const STARTS = 0.02, ENDS = 0.01;
/** The steps its level is followed in, in seconds. */
const STEP = 0.002;
/** How fast the number falls with the difference: this many dB make it 37. */
const FALL = 11;

/** What is kept of a sound for comparing it. */
export interface SoundPrint {
  /** The level of each band, in dB below the loudest band of all: over the whole sound, and at each moment of a note. */
  whole: Float32Array; moments: Float32Array[];
  /** The level of all bands at each moment, below the loudest moment. */
  course: number[];
  /** From its start until it is loud, in seconds. */
  attack: number;
  /** How even its spectrum is where it is strong, 0 for tones to 1 for noise. */
  noise: number;
  /** How long it sounds, and whether it had died away by then rather than being cut off. */
  secs: number; ended: boolean;
}

/** Which way one is unlike the other, in a few words, and by how much it tells, in dB. */
export interface Difference { text: string; by: number }
/** How alike: 100 for the same. apart: the same unrounded, in dB, 0 for the same: for telling small steps apart. tone, course, attack: the same of these alone; attack and course only of single notes. differs: where they differ most, the strongest first, as the second sound beside the first. */
export interface Likeness { score: number; apart: number; tone: number; course?: number; attack?: number; differs: Difference[] }

const db = (energy: number) => 10 * Math.log10(energy + 1e-20);
const edge = (band: number) => LOWEST * 2 ** ((band - 0.5) / PER_OCTAVE);

/** Works it out. x: one channel; passage: for bars of music rather than one note, which are compared by their average only. Null for silence. */
export function soundPrint(x: Float32Array, rate: number, passage = false): SoundPrint | null {
  const hop = Math.max(1, Math.round(STEP * rate)), levels = new Float32Array(Math.ceil(x.length / hop));
  for (let i = 0; i < x.length; i++) { const v = Math.abs(x[i]), h = Math.floor(i / hop); if (v > levels[h]) levels[h] = v; }
  const peak = levels.reduce((a, b) => Math.max(a, b), 0);
  if (!(peak > 1e-5)) return null;
  const first = levels.findIndex(v => v > peak * STARTS);
  let last = levels.length - 1;
  while (last > first && levels[last] <= peak * ENDS) last--;
  const from = first * hop, secs = ((last + 1 - first) * hop) / rate, ended = last < levels.length - 1;
  // Loud: the first time it is near the top of its first tenths of a second
  const early = levels.subarray(first, first + Math.ceil(0.5 / STEP)).reduce((a, b) => Math.max(a, b), 0), loud = levels.findIndex((v, i) => i >= first && v >= early * 0.8);

  const spectrum = new Spectrum(nearestSize(LOOK * rate)), energies = new Float32Array(spectrum.bins), step = rate / spectrum.size;
  const sum = new Float64Array(spectrum.bins);
  /** The energy in each band of the look around a time. */
  const look = (secsIn: number, into?: Float64Array) => {
    spectrum.energies(x, Math.round(from + secsIn * rate - spectrum.size / 4), energies);
    if (into) for (let k = 0; k < sum.length; k++) into[k] += energies[k];
    return inBands(energies, step);
  };
  const at = passage ? [] : MOMENTS.filter(t => t < Math.max(secs, 0.02)), grid = at.map(t => look(t)), count = Math.min(MOST_LOOKS, Math.max(4, Math.ceil(secs / (LOOK / 2))));
  for (let i = 0; i < count; i++) look(((i + 0.5) / count) * secs, sum);
  const all = inBands(sum, step), top = Math.max(...all), most = Math.max(...grid.flatMap(g => Array.from(g)), 1e-20), loudest = Math.max(...grid.map(total), 1e-20);
  return {
    whole: all.map(e => Math.max(-DEEP, db(e / top))), moments: grid.map(g => g.map(e => Math.max(-DEEP, db(e / most)))), course: grid.map(g => Math.max(-DEEP, db(total(g) / loudest))),
    attack: ((loud - first) * hop) / rate, noise: evenness(sum, step, all, top), secs, ended,
  };
}

const total = (g: Float32Array) => g.reduce((a, b) => a + b, 0);
/** The energy of a spectrum in each band. Bands narrower than its steps take their share of the nearest one. */
function inBands(energies: ArrayLike<number>, step: number): Float32Array {
  return Float32Array.from({ length: BANDS }, (_, b) => {
    const low = edge(b) / step, high = Math.min(edge(b + 1) / step, energies.length - 1);
    let e = 0;
    for (let k = Math.round(low); k < high + 0.5 && k < energies.length; k++) e += energies[k] * Math.max(0, Math.min(k + 0.5, high) - Math.max(k - 0.5, low));
    return e;
  });
}
/** How even the spectrum is inside its bands, weighted by their strength: only of those wide enough to tell. */
function evenness(sum: Float64Array, step: number, bands: Float32Array, top: number): number {
  let part = 0, weight = 0;
  for (let b = 0; b < BANDS; b++) {
    const low = Math.ceil(edge(b) / step), high = Math.min(sum.length, Math.floor(edge(b + 1) / step));
    if (high - low < 6 || bands[b] < top * 1e-4) continue;
    let mean = 0, logs = 0;
    for (let k = low; k < high; k++) { mean += sum[k]; logs += Math.log(sum[k] + 1e-20); }
    const w = Math.sqrt(bands[b]);
    part += w * Math.exp(logs / (high - low)) / (mean / (high - low));
    weight += w;
  }
  return weight ? part / weight : 0;
}

/** How far apart two rows of levels are, in dB, where the louder of the two counts for most; and how much one is above the other on the whole. Levels count beside each other, so a shift of all of them is taken out. */
function apart(a: Float32Array, b: Float32Array): number {
  const weight = a.map((v, i) => ((Math.max(v, b[i]) + DEEP) / DEEP) ** 2), all = total(weight);
  if (!all) return 0;
  const shift = a.reduce((s, v, i) => s + (b[i] - v) * weight[i], 0) / all;
  return a.reduce((s, v, i) => s + Math.min(MOST, Math.abs(b[i] - v - shift)) * weight[i], 0) / all;
}

/** Where the tone is told of, in Hz: the edges between its parts, and their names. */
const PARTS: readonly { below: number; name: string }[] = [
  { below: 160, name: 'below 160 Hz' }, { below: 600, name: '160 to 600 Hz' }, { below: 2000, name: '600 Hz to 2 kHz' }, { below: 6000, name: '2 to 6 kHz' }, { below: Infinity, name: 'above 6 kHz' }];
/** Differences smaller than this are not told, in dB. */
const TOLD = 3;

/** Compares two sounds: the first is the one to come near to. */
export function likeness(to: SoundPrint, of: SoundPrint): Likeness {
  const score = (d: number) => Math.round(100 * Math.exp(-d / FALL)), differs: Difference[] = [];
  let tone = apart(to.whole, of.whole);
  const noise = of.noise - to.noise;

  // The tone in words: how much louder each part is, beside the rest of the sound
  const weight = to.whole.map((v, i) => ((Math.max(v, of.whole[i]) + DEEP) / DEEP) ** 2), shift = to.whole.reduce((s, v, i) => s + (of.whole[i] - v) * weight[i], 0) / total(weight);
  for (let p = 0, b = 0; p < PARTS.length; p++) {
    let sum = 0, w = 0;
    for (; b < BANDS && LOWEST * 2 ** (b / PER_OCTAVE) < PARTS[p].below; b++) { sum += (of.whole[b] - to.whole[b] - shift) * weight[b]; w += weight[b]; }
    const by = w ? sum / w : 0;
    if (Math.abs(by) >= TOLD) differs.push({ text: `${Math.abs(Math.round(by))} dB ${by > 0 ? 'more' : 'less'} ${PARTS[p].name}`, by: Math.abs(by) * Math.min(1, w / 3) });
  }
  if (Math.abs(noise) > 0.12) differs.push({ text: noise > 0 ? 'noisier' : 'less noisy', by: Math.abs(noise) * 30 });
  tone += Math.abs(noise) * 10;

  if (!to.moments.length || !of.moments.length) return { score: score(tone), apart: tone, tone: score(tone), differs: differs.sort((a, b) => b.by - a.by) };

  // Beyond the end of one that was cut off, nothing is known of it
  const known = MOMENTS.filter(t => (to.ended || t < to.secs) && (of.ended || t < of.secs)).length, silent = new Float32Array(BANDS).fill(-DEEP);
  let along = 0, course = 0, w = 0, longest: { t: number; by: number } | undefined;
  for (let i = 0; i < Math.min(known, Math.max(to.moments.length, of.moments.length)); i++) {
    const a = to.course[i] ?? -DEEP, b = of.course[i] ?? -DEEP, matters = ((Math.max(a, b) + DEEP) / DEEP) ** 2 * (1 + MOMENTS[i]) ** 0.5;
    along += apart(to.moments[i] ?? silent, of.moments[i] ?? silent) * matters;
    course += Math.min(MOST, Math.abs(b - a)) * matters;
    w += matters;
    if (MOMENTS[i] >= 0.1 && Math.abs(b - a) >= 6 && (!longest || Math.abs(b - a) > Math.abs(longest.by) * 1.3)) longest = { t: MOMENTS[i], by: b - a };
  }
  if (w) { along /= w; course /= w; }
  const slower = Math.log2((of.attack + 0.005) / (to.attack + 0.005)), attack = Math.min(MOST, Math.abs(slower) * 5);
  if (longest) differs.push({ text: `${Math.abs(Math.round(longest.by))} dB ${longest.by > 0 ? 'louder' : 'quieter'} ${timeText(longest.t)} after its start: it ${longest.by > 0 ? 'holds or rings longer' : 'dies away sooner'}`, by: course });
  if (Math.abs(slower) > 0.6 && Math.abs(of.attack - to.attack) >= 0.008) differs.push({ text: `attack ${timeText(Math.abs(of.attack - to.attack))} ${slower > 0 ? 'slower' : 'faster'}`, by: attack * 0.6 });
  const all = 0.35 * tone + 0.25 * along + 0.25 * course + 0.15 * attack;
  return { score: score(all), apart: all, tone: score(tone), course: score(course), attack: score(attack), differs: differs.sort((a, b) => b.by - a.by) };
}

/** One sound to work out for comparing, in a worker: many may then be compared with it at once. */
export interface PrintJob { print: Float32Array; rate: number }
export interface PrintFound { print: SoundPrint | null }
export const printFound = ({ print, rate }: PrintJob): PrintFound => ({ print: soundPrint(print, rate) });

/** Two sounds to compare, in a worker. */
export interface LikenessJob { like: { to: Float32Array; toRate: number; of: Float32Array; ofRate: number; passage: boolean } }
export interface LikenessFound { likeness: Likeness | null }
/** Compares them; null if one is silent. */
export function likenessFound({ like: { to, toRate, of, ofRate, passage } }: LikenessJob): LikenessFound {
  const a = soundPrint(to, toRate, passage), b = soundPrint(of, ofRate, passage);
  return { likeness: a && b ? likeness(a, b) : null };
}
