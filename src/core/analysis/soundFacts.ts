// What can be measured of a sound without hearing it: its level, its note, where its strength lies and how that goes on in time, its attacks. The Analyse window shows some of it, and the assistant is told all of it (core/ai/analysisTool.ts).
import { loudnessOf, peakOf } from '../loudness';
import { findHits, type Hit } from '../onsets';
import { levelCourse, type LevelCourse } from '../silence';
import { nearestSize, Spectrum } from './fft';
import { pitchOf, type Pitch } from './pitch';
import { dbOf, FLOOR_DB } from './scale';
import { oneChannel } from './spectrogram';

/** The ten octaves that strengths are given for, by where each begins, in Hz; the last ends at 20 kHz. */
export const OCTAVES = Array.from({ length: 10 }, (_, i) => 20 * 2 ** i);
/** The most moments the course of a sound is told at. */
export const MOMENTS = 12;
/** What is quieter than this share of the peak counts as silence at the ends of a sound (−60 dB). */
const SILENT = 0.001;
/** Full scale, and how many samples there in a row are a clipped top rather than a peak that just reaches it. */
const FULL = 0.999, CLIPPED = 3;
/** The steps in which the level of a sound is followed, in seconds. */
const STEP = 0.005;
/** How long a sound must stay below half its level to have fallen, in seconds: longer than a low tone takes from one top to the next. */
const FELL = 0.04;
/** The most partials told, how far below the strongest one may be, in dB, and the length of the look at them, in seconds. */
const PARTIALS = 8, PARTIAL_DB = 45, LOOK = 0.34;

/** A tone in a sound: its frequency in Hz and its level in dB, where the strongest is 0. */
export interface Partial { hz: number; db: number }

/** What was measured. Times are in seconds; levels in dB, where 0 is as loud as can be. */
export interface SoundFacts {
  secs: number; channels: number;
  /** In LUFS; −∞ for silence, and for a sound shorter than a tenth of a second its mean level as that. */
  loudness: number;
  /** As a gain. */
  peak: number;
  /** How many tops are cut flat. */
  clipped: number;
  /** The silence at its start and at its end. */
  before: number; after: number;
  pitch: Pitch | null;
  /** The level in each octave over the whole sound. */
  octaves: number[];
  /** The frequency with as much strength above it as below, in Hz; null for silence. */
  centre: number | null;
  partials: Partial[];
  /** How even the spectrum is, from 0 (tones) to 1 (noise). */
  noise: number;
  /** From the start of the sound until it is loud, of the first hit where there are several; and from its loudest until it is 20 dB quieter, undefined if it never gets so quiet. */
  attack: number; decay?: number;
  /** What is struck in it, and how hard. */
  hits: Hit[];
  /** Its level along the way, from which its silences are found (core/silence.ts). */
  levels: LevelCourse;
  /** Its course: the level in each octave at up to MOMENTS moments, evenly apart. */
  course: { at: number; octaves: number[] }[];
  /** How alike left and right are: 1 for the same, 0 for nothing in common, −1 for opposites. Only of two channels. */
  alike?: number;
}

const rmsDb = (energy: number) => dbOf(Math.sqrt(energy));

/** The energies of a stretch, by octave, added to `into`. */
function addOctaves(energies: Float32Array, step: number, into: Float64Array) {
  for (let k = 1; k < energies.length; k++) {
    const o = Math.floor(Math.log2((k * step) / OCTAVES[0]));
    if (o >= 0 && o < OCTAVES.length) into[o] += energies[k];
  }
}

/** The levels of a sound every STEP seconds: the highest value in each. */
function levelsOf(x: Float32Array, rate: number): Float32Array {
  const hop = Math.max(1, Math.round(STEP * rate)), out = new Float32Array(Math.ceil(x.length / hop));
  for (let i = 0; i < x.length; i++) { const v = Math.abs(x[i]), h = Math.floor(i / hop); if (v > out[h]) out[h] = v; }
  return out;
}

/** The steps it takes to get loud from the first one: up to nearly the top it reaches before it falls to half of that and stays there, as a drum loop does between its hits. */
function attackSteps(levels: Float32Array, first: number): number {
  let top = 0, below = 0, end = levels.length;
  for (let i = first; i < levels.length; i++) {
    top = Math.max(top, levels[i]);
    below = levels[i] < top / 2 ? below + 1 : 0;
    if (below * STEP >= FELL) { end = i; break; }
  }
  for (let i = first; i < end; i++) if (levels[i] > top * 0.9) return i - first;
  return 0;
}

/** The strongest tones in the average of a few looks between two places. */
function partialsOf(x: Float32Array, rate: number, from: number, to: number): Partial[] {
  const spectrum = new Spectrum(nearestSize(LOOK * rate)), look = new Float32Array(spectrum.bins), mean = new Float32Array(spectrum.bins), step = rate / spectrum.size, times = 4;
  for (let i = 0; i < times; i++) {
    spectrum.amplitudes(x, Math.round(from + ((to - from) * (i + 0.5)) / times - spectrum.size / 2), look);
    for (let k = 0; k < mean.length; k++) mean[k] += look[k] / times;
  }
  const db = Array.from(mean, dbOf), found: Partial[] = [];
  for (let k = 3; k < db.length - 3; k++) {
    if (db[k] <= FLOOR_DB || [1, 2, 3].some(n => db[k - n] > db[k] || db[k + n] >= db[k])) continue;
    // The top of the curve through the three highest
    const bend = db[k - 1] - 2 * db[k] + db[k + 1], by = bend < 0 ? (0.5 * (db[k - 1] - db[k + 1])) / bend : 0;
    found.push({ hz: (k + by) * step, db: db[k] - 0.25 * (db[k - 1] - db[k + 1]) * by });
  }
  const top = Math.max(...found.map(p => p.db));
  return found.map(p => ({ ...p, db: p.db - top })).filter(p => p.db > -PARTIAL_DB).sort((a, b) => b.db - a.db).slice(0, PARTIALS).sort((a, b) => a.hz - b.hz);
}

/** How far the wave jumps where a loop goes round, beyond the step it was making anyway, as a share of the peak. Places are in samples. */
export function loopJump(x: Float32Array, { from, to }: { from: number; to: number }): number {
  if (to - from < 3 || to > x.length) return 0;
  const step = (x[from + 1] - x[from] + x[to - 1] - x[to - 2]) / 2, peak = peakOf([x]);
  return peak ? Math.abs(x[from] - x[to - 1] - step) / peak : 0;
}

/** Measures a sound. */
export function soundFacts(channels: readonly Float32Array[], rate: number): SoundFacts {
  const x = oneChannel(channels), secs = x.length / rate, peak = peakOf(channels), silent = OCTAVES.map(() => FLOOR_DB);
  if (!(peak > 0)) return { secs, channels: channels.length, loudness: -Infinity, peak: 0, clipped: 0, before: secs, after: 0, pitch: null, octaves: silent, centre: null, partials: [], noise: 0, attack: 0, hits: [], levels: levelCourse(channels, rate), course: [] };

  // Where it begins, ends and is loudest
  const levels = levelsOf(x, rate), hop = Math.max(1, Math.round(STEP * rate)), loudest = levels.reduce((a, b) => Math.max(a, b), 0);
  const first = levels.findIndex(v => v > loudest * SILENT), lastFromEnd = [...levels].reverse().findIndex(v => v > loudest * SILENT), last = levels.length - 1 - lastFromEnd;
  const topAt = levels.indexOf(loudest), falls = levels.findIndex((v, i) => i > topAt && levels.subarray(i, i + 4).every(w => w < loudest * 0.1) && v < loudest * 0.1);
  // The part that is loud, past the attack: there the note is looked for
  const quiet = levels.findIndex((v, i) => i > topAt && v < loudest * 0.03), start = Math.min(topAt * hop, x.length - 1), end = Math.min(x.length, (quiet < 0 ? levels.length : quiet) * hop);
  const [from, to] = end - start > 0.03 * rate ? [start, end] : [Math.max(0, first * hop), Math.min(x.length, (last + 1) * hop)];

  // Strengths: over the whole, and at moments
  const spectrum = new Spectrum(nearestSize(Math.min(0.17 * rate, Math.max(256, x.length)))), energies = new Float32Array(spectrum.bins), step = rate / spectrum.size;
  const count = Math.max(1, Math.min(600, Math.ceil((x.length / spectrum.size) * 2))), moments = Math.max(1, Math.min(MOMENTS, Math.ceil(secs / 0.06))), whole = new Float64Array(spectrum.bins);
  const course = Array.from({ length: moments }, () => ({ sum: new Float64Array(OCTAVES.length), n: 0 }));
  for (let i = 0; i < count; i++) {
    const middle = ((i + 0.5) / count) * x.length, m = course[Math.min(moments - 1, Math.floor((middle / x.length) * moments))];
    spectrum.energies(x, Math.round(middle - spectrum.size / 2), energies);
    for (let k = 0; k < whole.length; k++) whole[k] += energies[k] / count;
    addOctaves(energies, step, m.sum);
    m.n++;
  }
  const octaves = new Float64Array(OCTAVES.length);
  addOctaves(Float32Array.from(whole), step, octaves);
  let all = 0, half = 0, centre = 0, logs = 0, kinds = 0;
  for (let k = 1; k < whole.length; k++) all += whole[k];
  for (let k = 1; k < whole.length && half < all / 2; k++) { half += whole[k]; centre = k * step; }
  // Evenness is counted where there is something at all, octave by octave, as noise is seldom even over the whole range
  const strongest = Math.max(...octaves);
  let even = 0;
  for (let o = 0; o < OCTAVES.length; o++) {
    if (octaves[o] < strongest * 0.01) continue;
    let sum = 0, n = 0;
    logs = 0;
    for (let k = Math.max(1, Math.ceil(OCTAVES[o] / step)); k < whole.length && k * step < OCTAVES[o] * 2; k++) { sum += whole[k]; logs += Math.log(whole[k] + 1e-20); n++; }
    if (n < 4) continue;
    even += (Math.exp(logs / n) / (sum / n)) * octaves[o];
    kinds += octaves[o];
  }

  let clipped = 0;
  for (const c of channels) for (let i = 0, run = 0; i < c.length; i++) { run = Math.abs(c[i]) >= FULL ? run + 1 : 0; if (run === CLIPPED) clipped++; }
  let alike: number | undefined;
  if (channels.length > 1) {
    let lr = 0, ll = 0, rr = 0;
    for (let i = 0; i < x.length; i++) { const l = channels[0][i], r = channels[1][i]; lr += l * r; ll += l * l; rr += r * r; }
    alike = ll && rr ? lr / Math.sqrt(ll * rr) : 0;
  }
  const loud = loudnessOf(channels, rate);
  return {
    secs, channels: channels.length, peak, clipped, alike, pitch: pitchOf(x, rate, from, to), octaves: Array.from(octaves, rmsDb), centre, noise: kinds ? even / kinds : 0,
    // The standard leaves out what is very quiet; its mean level still says something
    loudness: loud > -Infinity ? loud : -0.691 + 10 * Math.log10(all + 1e-20),
    before: (first * hop) / rate, after: (lastFromEnd * hop) / rate,
    partials: partialsOf(x, rate, from, to), attack: attackSteps(levels, Math.max(0, first)) * (hop / rate), decay: falls < 0 ? undefined : ((falls - topAt) * hop) / rate,
    hits: findHits(x, rate), levels: levelCourse(channels, rate),
    course: course.map((m, i) => ({ at: ((i + 0.5) / moments) * secs, octaves: Array.from(m.sum, e => (m.n ? rmsDb(e / m.n) : FLOOR_DB)) })),
  };
}
