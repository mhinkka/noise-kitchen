// Measures the General MIDI instruments as a song plays them, so that their levels can be matched. The tests have no real
// sound, so this runs in the browser. With the dev server open, in the page's console:
//   (await import('/tools/gmLevels.ts')).measure(1, 24).then(console.table)
import { renderSong } from '../src/audio/offline';
import { songOfParts, type MidiPart } from '../src/core/midiImport';
import { PRESETS, type Preset } from '../src/presets';
import { asChosen } from '../src/core/instrumentInfo';

const SR = 44100;
/** The songs are rendered this quiet, so that the limiter at the end stays out of it. */
const QUIET = 0.1;
/** Seconds of a window whose loudness counts: about how long the ear takes. */
const WINDOW = 0.25;

/** The note in the middle of where each program usually plays. */
function middle(gm: number): number {
  if (gm >= 33 && gm <= 40) return 40;
  if ([43, 44, 48, 58, 59, 68, 71, 88, 117, 118].includes(gm)) return 48;
  if ([9, 10, 11, 14, 73, 79, 113].includes(gm)) return 79;
  if (gm >= 65 && gm <= 80) return 67;
  return 60;
}

/** What is measured of an instrument. Loudness is in decibels, peaks are shares of full scale. */
export interface Reading {
  gm: number; name: string;
  /** One note at the computer keyboard's velocity, and the same an octave lower and higher. */ loud: number; low: number; high: number;
  /** The highest peak of four notes at full velocity. */ chordPeak: number;
  /** How far the note is from its pitch, in cents, by its period; NaN where there is none. */ cents: number;
  /** The loudness three seconds after a note of one second ends, below its loudest. */ tail: number;
  /** Rendering time as a share of real time. */ cost: number;
}

/** Notes on one instrument, rendered. */
async function play(p: Preset, notes: [pitch: number, vel: number][], seconds: number, length = 1): Promise<Float32Array> {
  const part: MidiPart = { name: p.name, gm: p.gm!, vol: 1, pan: 0, notes: notes.map(([pitch, vel]) => ({ pitch, vel, start: 0, length })) };
  const song = songOfParts({ bpm: 60, beatsPerBar: 4 }, 'x', [{ part, instrument: asChosen(p.patch, p.name, p) }]);
  const b = await renderSong({ ...song, vol: QUIET, tracks: song.tracks.map(t => ({ ...t, vol: 1 })) }, { from: 0, to: length, tail: seconds - length }, { sampleRate: SR });
  const l = b.getChannelData(0), r = b.getChannelData(1);
  return l.map((v, i) => (v + r[i]) / 2 / QUIET);
}

/** The loudest window from a moment on, in decibels below full scale, after a high-pass and a lift of the highs like the ear's. */
function loudness(x: Float32Array, from = 0): number {
  let lp = 0, lo = 0, e = 0, best = 0;
  const n = Math.round(WINDOW * SR), q = new Float32Array(x.length);
  for (let i = 0; i < x.length; i++) {
    lp += (x[i] - lp) * 0.009; // about 60 Hz
    const h = x[i] - lp;
    lo += (h - lo) * 0.2; // about 1.5 kHz: what is above it counts 4 dB more
    const y = lo + (h - lo) * 1.58;
    if (i < from * SR) continue;
    q[i] = y * y;
    e += q[i] - (i >= n ? q[i - n] : 0);
    best = Math.max(best, e);
  }
  return 10 * Math.log10(best / n + 1e-12);
}

/** Cents between a note and what is heard, by the period that repeats best near the one expected. */
function detune(x: Float32Array, pitch: number): number {
  const want = SR / (440 * 2 ** ((pitch - 69) / 12)), at = Math.round(0.12 * SR), n = Math.min(12000, Math.round(want * 40));
  let best = -1, period = 0, whole = 0;
  const alike = (lag: number) => {
    let s = 0, a = 0, b = 0;
    for (let i = at; i < at + n; i++) { const j = i + lag, k = Math.floor(j), v = x[k] + (x[k + 1] - x[k]) * (j - k); s += x[i] * v; a += x[i] * x[i]; b += v * v; }
    return s / Math.sqrt(a * b + 1e-12);
  };
  // Several periods at once give a finer answer
  const many = Math.max(1, Math.min(8, Math.floor(2000 / want)));
  for (let c = -100; c <= 100; c += 4) { const lag = want * many * 2 ** (c / 1200), s = alike(lag); if (s > best) { best = s; period = c; } }
  whole = alike(want * 2 ** (period / 1200));
  return best > 0.5 && whole > 0.3 ? -period : NaN;
}

const round = (v: number, d = 1) => Math.round(v * 10 ** d) / 10 ** d;

/** Measures one instrument. */
export async function measureOne(p: Preset): Promise<Reading> {
  const m = middle(p.gm as number), t0 = performance.now(), one = await play(p, [[m, 0.8]], 4);
  const cost = (performance.now() - t0) / 4000;
  const chord = await play(p, [0, 4, 7, 12].map(i => [m + i, 1]), 1.5);
  const loud = loudness(one);
  return {
    gm: p.gm as number, name: p.name, loud: round(loud), low: round(loudness(await play(p, [[m - 12, 0.8]], 1.5))), high: round(loudness(await play(p, [[m + 12, 0.8]], 1.5))),
    chordPeak: round(chord.reduce((a, v) => Math.max(a, Math.abs(v)), 0), 2), cents: detune(one, m), tail: round(loudness(one, 3.6) - loud), cost: round(cost, 3),
  };
}

/** Measures the instruments of the programs between two numbers. */
export async function measure(from: number, to: number): Promise<Reading[]> {
  const out: Reading[] = [];
  for (const p of PRESETS.filter(x => typeof x.gm === 'number' && x.gm >= from && x.gm <= to).sort((a, b) => Number(a.gm) - Number(b.gm))) out.push(await measureOne(p));
  return out;
}
