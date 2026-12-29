// Where SCOPE begins its picture: a tone stands still, and slow signals roll by without a stop.
import { describe, expect, it } from 'vitest';
import { pictureStart } from '../../src/audio/scopeTrigger';

const RATE = 8000;
/** The last 1.25 s of a signal as it is at a moment, newest last. */
const held = (at: number, f: (t: number) => number, secs = 1.25) => Float32Array.from({ length: secs * RATE }, (_, i) => f(at - secs + (i + 1) / RATE));
/** The time shown at the left edge at each of 60 frames of a second. */
const lefts = (f: (t: number) => number, window: number, secs = 1.25) => Array.from({ length: 60 }, (_, k) => {
  const at = 5 + k / 60, x = held(at, f, secs);
  return at - secs + (pictureStart(x, window * RATE, RATE) + 1) / RATE;
});
const moves = (x: number[]) => x.slice(1).map((v, i) => v - x[i]);
const STEPS = [3, -2, 4, -5, 1, -1, 2];

describe('the picture of SCOPE', () => {
  it('rolls by evenly in a long window for steps, an LFO and an envelope', () => {
    for (const f of [(t: number) => STEPS[Math.floor(t * 6.6) % 7], (t: number) => Math.sin(t * 6), (t: number) => Math.exp(-(t % 0.5) * 8)])
      for (const d of moves(lefts(f, 1))) expect(d).toBeCloseTo(1 / 60, 3);
  });

  it('shows a tone from the same point of its wave, in a long window as in a short one', () => {
    for (const [window, secs] of [[1, 1.25], [0.02, 0.68]]) for (const hz of [41, 110, 440])
      for (const t of lefts(x => Math.sin(2 * Math.PI * hz * x), window, secs)) { const turn = (t * hz) % 1; expect(Math.min(turn, 1 - turn), `${hz} Hz in ${window} s`).toBeLessThan(hz / RATE + 1e-3); }
  });

  it('goes on after a tone has ended, within a moment', () => {
    const ended = lefts(t => (t < 4.1 ? Math.sin(2 * Math.PI * 200 * t) : 0), 1);
    expect(Math.max(...moves(ended))).toBeLessThan(0.07);
    expect(ended[59]).toBeCloseTo(5 + 59 / 60 - 1, 2);
  });
});
