// A long piece of music boiled down to what its beat, key and chords are read from: how much starts at each moment, and how strong each note of the
// keyboard is. A few numbers for each moment, so that a song of many minutes fits in memory. Read by beats.ts and chroma.ts.
import { nearestSize, Spectrum } from './fft';
import { hzOf, noteOf } from './scale';

/** The sample rate that is enough for this, about: a sound of a higher one is thinned out first. */
const ENOUGH = 22050;
/** The least time between two looks for what starts, and the lengths of a look for that and of one for notes, in seconds. */
const HOP = 0.0116, SHORT = 0.046, LONG = 0.186;
/** The notes followed, as MIDI notes: from E1, the lowest of a bass, for five and a half octaves. */
export const LOW_TONE = 28, TONES = 66;
/** What is above this counts as low in what starts: kick drums and basses, in Hz. */
const BASS_HZ = 150;
/** How far from a note of the keyboard a tone may be, in semitones. */
const OFF_NOTE = 0.4;

/** What is kept. hop: seconds between two moments of `starts` and `lows`: how much more there is than just before, over all pitches and in the bass; toneHop: between two of `tones`, TONES strengths each. */
export interface MusicCourse { secs: number; hop: number; starts: Float32Array; lows: Float32Array; toneHop: number; tones: Float32Array }

/** Thins a sound out to about half, a third … of its samples, by their averages. */
function thinned(x: Float32Array, rate: number): { x: Float32Array; rate: number } {
  const by = Math.max(1, Math.round(rate / ENOUGH));
  if (by === 1) return { x, rate };
  const out = new Float32Array(Math.floor(x.length / by));
  for (let i = 0, k = 0; i < out.length; i++) { let v = 0; for (let n = 0; n < by; n++) v += x[k++]; out[i] = v / by; }
  return { x: out, rate: rate / by };
}

/** Works it out. x: one channel. progress: told how much is done, from 0 to 1. */
export function musicCourse(sound: Float32Array, soundRate: number, progress?: (done: number) => void): MusicCourse {
  const { x, rate } = thinned(sound, soundRate), short = new Spectrum(nearestSize(SHORT * rate)), long = new Spectrum(nearestSize(LONG * rate));
  const step = Math.round(HOP * rate), count = Math.max(1, Math.floor(x.length / step)), every = 4, starts = new Float32Array(count), lows = new Float32Array(count);
  const tones = new Float32Array(Math.ceil(count / every) * TONES), amps = new Float32Array(short.bins), look = new Float32Array(long.bins), lowBins = Math.round((BASS_HZ * short.size) / rate);
  let before = new Float32Array(short.bins), older = new Float32Array(short.bins);
  for (let t = 0; t < count; t++) {
    short.amplitudes(x, t * step - short.size / 2, amps);
    let all = 0, low = 0;
    for (let k = 1; k < amps.length; k++) {
      const v = Math.log(1 + 200 * amps[k]), rise = Math.max(0, v - Math.max(before[k], older[k]));
      all += rise;
      if (k <= lowBins) low += rise;
      older[k] = v;
    }
    [before, older] = [older, before];
    starts[t] = all / amps.length; lows[t] = low / lowBins;
    if (t % every === 0) addTones(long.amplitudes(x, t * step - long.size / 2, look), rate / long.size, tones.subarray((t / every) * TONES, (t / every + 1) * TONES));
    if (progress && t % 500 === 0) progress(t / count);
  }
  return { secs: x.length / rate, hop: step / rate, starts, lows, toneHop: (step * every) / rate, tones };
}

/** The strengths of the notes in a spectrum: of each top in it that lies near one. */
function addTones(m: Float32Array, step: number, into: Float32Array) {
  const last = Math.min(m.length - 2, Math.ceil(hzOf(LOW_TONE + TONES) / step));
  for (let k = Math.max(2, Math.floor(hzOf(LOW_TONE - 1) / step)); k <= last; k++) {
    if (m[k] <= m[k - 1] || m[k] < m[k + 1] || m[k] < 1e-5) continue;
    const by = (0.5 * (m[k - 1] - m[k + 1])) / (m[k - 1] - 2 * m[k] + m[k + 1] || 1), note = noteOf((k + by) * step), n = Math.round(note) - LOW_TONE;
    if (n >= 0 && n < TONES && Math.abs(note - Math.round(note)) <= OFF_NOTE) into[n] = Math.max(into[n], m[k]);
  }
}
