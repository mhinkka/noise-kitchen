import { describe, expect, it } from 'vitest';
import { AdsrCurve } from '../../src/audio/adsrCurve';

describe('the curve of ADSR', () => {
  it('rises to its peak, falls to its sustain and dies away', () => {
    const c = new AdsrCurve();
    expect([c.valueAt(1), c.positionAt(1), c.idleAt(1)]).toEqual([0, null, true]);
    c.attack(1, 0.1, 0.1, 5);
    expect(c.valueAt(1.1)).toBeCloseTo(10);
    expect(c.valueAt(3)).toBeCloseTo(5);
    c.release(3, 0.5);
    expect(c.positionAt(2.9)).toMatchObject({ stage: 'held' });
    expect(c.positionAt(3.25)).toEqual({ stage: 'released', t: 0.25 });
    expect(c.positionAt(5)).toBeNull();
    expect([c.idleAt(3.5), c.idleAt(5)]).toEqual([false, true]);
  });

  it('knows where it is while the end of a note and the notes after it are scheduled already', () => {
    const c = new AdsrCurve();
    c.attack(1, 0.01, 0.1, 5);
    c.release(1.1, 0.2); c.attack(1.2, 0.01, 0.1, 5); c.release(1.3, 0.2); c.attack(1.4, 0.01, 0.1, 5);
    expect([1.05, 1.15, 1.25, 1.35, 1.45].map(t => c.positionAt(t)?.stage)).toEqual(['held', 'released', 'held', 'released', 'held']);
    expect(c.valueAt(1.05)).toBeGreaterThan(5);
    c.forget(1.25);
    expect([1.25, 1.35, 1.45].map(t => c.positionAt(t)?.stage)).toEqual(['held', 'released', 'held']);
  });

  it('starts a new note from where the last one is, and drops what was scheduled after a change', () => {
    const c = new AdsrCurve();
    c.attack(1, 0.01, 0.1, 5);
    expect(c.attack(2, 0.01, 0.1, 5).v0).toBeCloseTo(5);
    c.release(1.5, 0.2);
    expect(c.positionAt(2.1)).toBeNull();
    expect(c.release(3, 0.2)).toBeNull();
  });
});
