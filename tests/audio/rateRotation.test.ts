import { describe, expect, it } from 'vitest';
import { RATES, RateRotation, type RateStore } from '../../src/audio/rateRotation';

/** A store in memory, standing in for localStorage. */
const memory = (): RateStore & { data: Map<string, string> } => {
  const data = new Map<string, string>();
  return { data, getItem: k => data.get(k) ?? null, setItem: (k, v) => { data.set(k, v); } };
};

describe('RateRotation', () => {
  it('offers 40 different rates between 44.1 and 48 kHz', () => {
    expect(new Set(RATES).size).toBe(40);
    expect(Math.min(...RATES)).toBe(44100);
    expect(Math.max(...RATES)).toBe(48000);
  });

  it("starts at the device's own rate on a first visit, then moves on to rates not used yet", () => {
    const r = new RateRotation(memory());
    expect(r.current()).toBeUndefined();
    const seen = [r.next(48000), r.next(44100), r.next(47900)];
    expect(seen).toEqual([44100, 47900, 47800]);
    expect(r.current()).toBe(47800);
  });

  it('remembers its place across visits', () => {
    const store = memory();
    new RateRotation(store).next(48000);
    new RateRotation(store).next(44100);
    expect(new RateRotation(store).current()).toBe(47900);
  });

  it('uses every rate once before coming back to the first', () => {
    const r = new RateRotation(memory()), seen = new Set<number>();
    for (let i = 0; i < RATES.length; i++) seen.add(r.next());
    expect(seen.size).toBe(RATES.length);
    expect(r.next()).toBe(48000);
  });

  it('never moves to the rate it is leaving', () => {
    const r = new RateRotation(memory());
    expect(r.next(48000)).toBe(44100); // a device at 48 kHz: the first restart skips it
    const s = memory();
    expect(new RateRotation(s).next(44100)).toBe(48000);
  });

  it('ignores a damaged stored place, and works with no storage at all', () => {
    const store = memory();
    store.data.set('modsynth.audioRate.v1', 'oops');
    expect(new RateRotation(store).current()).toBeUndefined();
    const none = new RateRotation(null);
    expect(none.current()).toBeUndefined();
    expect(RATES).toContain(none.next());
  });
});
