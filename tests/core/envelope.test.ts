// Envelopes: their value at any time while a note is held and after, the stretches they are played in, and moving their points.
import { describe, expect, it } from 'vitest';
import { addPoint, EnvelopeWalk, envelopeAfter, envelopeValue, movePoint, removePoint, sanitizeEnvelope, type Envelope } from '../../src/core/envelope';

const env: Envelope = { points: [[0, 0], [1, 1], [2, 0.5], [4, 0]], hold: 2 };
const looped: Envelope = { ...env, hold: undefined, loop: [1, 2] };
const value = (e: Envelope, secs: number, letGo = Infinity) => {
  const at = envelopeAfter(e, 0, Math.min(secs, letGo), true);
  return envelopeValue(e, secs > letGo ? envelopeAfter(e, at, secs - letGo, false) : at);
};

describe('an envelope', () => {
  it('waits where the note is held, and goes on when it is let go', () => {
    expect([0, 0.5, 1, 1.5, 2, 9].map(t => value(env, t))).toEqual([0, 0.5, 1, 0.75, 0.5, 0.5]);
    expect([10, 11, 12, 20].map(t => value(env, t, 10))).toEqual([0.5, 0.25, 0, 0]);
    expect(value(env, 1, 0.5)).toBe(1); // let go before it got there, it does not wait
    expect(value(env, 3, 0.5)).toBe(0.25);
  });

  it('goes round its loop, held or not', () => {
    expect([1.5, 2, 2.5, 3.5].map(t => value(looped, t))).toEqual([0.75, 1, 0.75, 0.75]);
    expect(value(looped, 3.5, 0.5)).toBe(0.75);
    // A loop that ends where the note is held is left when it is let go
    expect(value({ ...looped, hold: 2 }, 5)).toBe(0.5);
    expect(value({ ...looped, hold: 2 }, 6, 5)).toBe(0.25);
  });

  it('is walked in stretches that say the same', () => {
    const steps = (e: Envelope, from: number, held: boolean, n = 9) => { const w = new EnvelopeWalk(e, from, held); return Array.from({ length: n }, () => w.next()).filter(Boolean); };
    expect(steps(env, 0, true)).toEqual([{ secs: 1, value: 1 }, { secs: 1, value: 0.5 }]);
    expect(steps(env, 1.5, false)).toEqual([{ secs: 0.5, value: 0.5 }, { secs: 2, value: 0 }]);
    expect(steps(looped, 0, true, 3)).toEqual([{ secs: 1, value: 1 }, { secs: 1, value: 0.5, jump: 1 }, { secs: 1, value: 0.5, jump: 1 }]);
    const w = new EnvelopeWalk(env, 0, true);
    while (w.next());
    expect(w.ended).toBe(false);
  });

  it('is checked when read back', () => {
    expect(sanitizeEnvelope({ points: [[0, 5], ['x', 1], [0, -3], [1, 0.5]], hold: 7, loop: [2, 1] }, 0, 1)).toEqual({ points: [[0, 1], [0.001, 0], [1, 0.5]] });
    expect(sanitizeEnvelope(env, 0, 1)).toEqual(env);
    for (const bad of [null, 3, {}, { points: [[0, 1]] }, { points: 'x' }]) expect(sanitizeEnvelope(bad, 0, 1)).toBeUndefined();
    expect(sanitizeEnvelope({ points: Array.from({ length: 40 }, (_, i) => [i, 0]) }, 0, 1)!.points).toHaveLength(12);
  });

  it('keeps its points in order, and its marks on their points', () => {
    expect(movePoint(env, 1, 9, 0.2).points[1]).toEqual([1.999, 0.2]);
    expect(movePoint(env, 0, 1, 0.2).points[0]).toEqual([0, 0.2]);
    const { env: more, index } = addPoint({ ...env, loop: [1, 3] }, 0.5, 0.5)!;
    expect([index, more.points.length, more.hold, more.loop]).toEqual([1, 5, 3, [2, 4]]);
    expect(removePoint(more, 1)).toEqual({ ...env, loop: [1, 3] });
    expect(removePoint(more, 3).hold).toBeUndefined();
    expect(removePoint(more, 0)).toBe(more);
    expect(addPoint(env, 1, 0)).toBeNull();
  });
});
