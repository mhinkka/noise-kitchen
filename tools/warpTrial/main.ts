// A page to judge by ear the warps and the unison of WAVE (docs/wavetable-plan.md, phase 4): a melody from low to high notes, with each warp swept or
// standing still. See vite.config.ts here for how to build it.
import { WaveDsp } from '../../src/audio/waveDsp';
import { WARPS } from '../../src/core/waveWarp';
import { preparedWave } from '../../src/core/wavetable';
import type { PreparedTable } from '../../src/core/wavetableBands';
import { level, RATE, showTrial, type Sound } from '../trialPage';

const BLOCK = 128, SECS = 8;
/** What is played: semitones from C4, half a second each. */
const LOW = [-24, -24, -12, -17, -21, -21, -9, -14, -24, -24, -12, -17, -19, -17, -14, -12];
const HIGH = [0, 7, 12, 16, 19, 24, 28, 31, 36, 31, 28, 24, 19, 16, 12, 7];

/** Plays notes with WAVE by itself, each opened and closed softly. warp: how far, by the share of the whole. */
function played(table: PreparedTable, notes: readonly number[], settings: object, warp: (share: number) => number): AudioBuffer {
  const n = RATE * SECS, l = new Float32Array(n), r = new Float32Array(n), d = new WaveDsp(RATE), none = new Float32Array(BLOCK), each = n / notes.length;
  Object.assign(d.p, { key: table.key, table, pos: 0.7, ...settings });
  for (let at = 0; at + BLOCK <= n; at += BLOCK) {
    d.p.warp = warp(at / n);
    d.process([none.fill(0).map((_, i) => notes[Math.floor((at + i) / each)] / 12)], l.subarray(at, at + BLOCK), r.subarray(at, at + BLOCK));
  }
  for (const x of [l, r]) for (let i = 0; i < n; i++) { const t = (i % each) / RATE, left = (each - (i % each)) / RATE; x[i] *= Math.min(1, t / 0.004, left / 0.02) * (0.35 + 0.65 * Math.exp(-3 * t)); }
  const buf = new AudioBuffer({ numberOfChannels: 2, length: n, sampleRate: RATE });
  buf.copyToChannel(l, 0); buf.copyToChannel(r, 1);
  return level(buf);
}

const there = (share: number) => 1 - Math.abs(2 * share - 1);
const UNISON = ['One', '2, ±5 ct', '3, ±10 ct', '5, ±12 ct', '5, ±25 ct', '5, ±50 ct'], COPIES: readonly (readonly [number, number])[] = [[1, 0], [2, 0.1], [3, 0.2], [5, 0.24], [5, 0.5], [5, 1]];

/** The card of a table with every warp. */
const warps = (name: string, about: string, table: PreparedTable): Sound => ({ name, about, rows: [
  ...([['Low, swept', LOW, there], ['High, swept', HIGH, there], ['Low, at 100%', LOW, () => 1], ['High, at 100%', HIGH, () => 1]] as const).map(([row, notes, warp]) => ({
    name: row, make: async (kind: number) => played(table, notes, { kind }, warp),
  })),
] });
const unison = (name: string, about: string, table: PreparedTable): Sound => ({ name, about, changes: UNISON, rows: [
  ...([['Low', LOW], ['High', HIGH]] as const).map(([row, notes]) => ({ name: row, make: async (i: number) => played(table, notes, { uni: COPIES[i][0], det: COPIES[i][1] }, () => 0) })),
] });

showTrial([...WARPS], [
  warps('Classic shapes', 'A wave between saw and square: bright, so faults show most.', preparedWave({ built: 'classic' })),
  warps('Sine', 'The purest wave: all that is added comes from the warp.', preparedWave({ frames: [{ tones: [1] }] })),
  warps('Vowels', 'A wave with a shape of its own.', preparedWave({ built: 'vowels' })),
  unison('Unison, a bright wave', 'Copies of one voice, spread from left to right: best heard with headphones.', preparedWave({ built: 'classic' })),
  unison('Unison, a soft wave', 'The same with the Glass table.', preparedWave({ built: 'glass' })),
]);
