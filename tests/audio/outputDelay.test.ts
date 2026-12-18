// The output-delay watch: when the sound has fallen behind for good, and when it has not.
import { describe, expect, it } from 'vitest';
import { DelayWatch } from '../../src/audio/outputDelay';

/** Feeds readings (seconds) to a new watch and returns its verdicts. */
const run = (readings: number[], w = new DelayWatch()) => readings.map(r => w.read(r));

describe('DelayWatch', () => {
  it('ignores the first readings while the output settles, then learns the best delay', () => {
    const w = new DelayWatch();
    run([0.5, 0.5, 0.04, 0.05], w);
    expect(w.baseline).toBe(0.04);
  });

  it('never restarts a steady output, even a slow one', () => {
    expect(run([0, 0, ...Array(100).fill(0.3)])).not.toContain('restart');
  });

  it('shrugs off a short spike', () => {
    expect(run([0, 0, 0.04, 0.04, 0.5, 0.5, 0.04, 0.5, 0.04])).not.toContain('restart');
  });

  it('restarts once the delay has stayed well above the best for three readings', () => {
    const v = run([0, 0, 0.04, 0.05, 0.3, 0.31, 0.32]);
    expect(v.indexOf('restart')).toBe(6);
  });

  it('catches a delay that creeps up slowly', () => {
    const creeping = Array.from({ length: 60 }, (_, i) => 0.04 + i * 0.005);
    expect(run([0, 0, ...creeping])).toContain('restart');
  });

  it('learns afresh after a restart, so a restart that did not help is not repeated', () => {
    const w = new DelayWatch();
    run([0, 0, 0.04, 0.3, 0.3, 0.3], w); // restarts
    expect(w.baseline).toBeNull();
    expect(run([0.3, 0.3, ...Array(20).fill(0.3)], w)).not.toContain('restart');
    expect(w.baseline).toBe(0.3);
  });
});
