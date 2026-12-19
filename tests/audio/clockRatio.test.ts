// DIV's clock arithmetic: divisions count clocks, multiplications spread gates across the measured period.
import { describe, expect, it } from 'vitest';
import { ClockRatio, RATIOS, ratioLabel } from '../../src/audio/clockRatio';

/** Feeds clocks every `period` s from t = 1, n of them, and returns the times the output rose. */
function rises(ratio: number, period: number, n: number, r = new ClockRatio()) {
  r.ratio = ratio;
  const out: number[] = [];
  for (let i = 0; i < n; i++) {
    const t = 1 + i * period;
    r.clock(t);
    // hand out what is due before the next clock, as the module's ticks do
    for (const e of r.due(t + period - 1e-9)) if (e.on) out.push(+e.t.toFixed(6));
  }
  return out;
}

describe('ClockRatio', () => {
  it('divides: a gate on the first of every n clocks', () => {
    expect(rises(1 / 4, 0.5, 9)).toEqual([1, 3, 5]);
    expect(rises(1 / 3, 1, 7)).toEqual([1, 4, 7]);
  });

  it('passes the clock through at ×1', () => {
    expect(rises(1, 0.5, 3)).toEqual([1, 1.5, 2]);
  });

  it('multiplies once the period is known, evenly across each clock', () => {
    // The first clock gives one gate; from the second on, four per clock
    expect(rises(4, 1, 3)).toEqual([1, 2, 2.25, 2.5, 2.75, 3, 3.25, 3.5, 3.75]);
  });

  it('makes gates half their period long', () => {
    const r = new ClockRatio();
    r.ratio = 1 / 2;
    r.clock(1); r.due(2); r.clock(2); r.clock(3);
    const e = r.due(10);
    expect(e).toEqual([{ t: 3, on: true }, { t: 4, on: false }]); // two clocks of 1 s: a 2 s period, 1 s high
  });

  it('follows a change of tempo from the next clock, dropping gates not handed out yet', () => {
    const r = new ClockRatio();
    r.ratio = 2;
    r.clock(0); r.due(0.5); r.clock(1);
    expect(r.due(1.1)).toEqual([{ t: 1, on: true }]);
    r.clock(1.5); // twice as fast now: the gate planned at 2 is dropped, the one that started at 1 still ends at 1.25
    expect(r.due(3)).toEqual([
      { t: 1.25, on: false }, { t: 1.5, on: true }, { t: 1.625, on: false }, { t: 1.75, on: true }, { t: 1.875, on: false },
    ]);
  });

  it('ends a gate already high when a new clock comes, so the output never sticks', () => {
    const r = new ClockRatio();
    r.ratio = 1;
    r.clock(0); r.due(0.5); r.clock(1);
    expect(r.due(1.01)).toEqual([{ t: 1, on: true }]);
    r.clock(1.2);
    expect(r.due(1.21)).toEqual([{ t: 1.2, on: false }, { t: 1.2, on: true }]);
  });

  it('starts the divisions again after a reset', () => {
    const r = new ClockRatio();
    r.ratio = 1 / 4;
    const ons: number[] = [];
    const run = (f: () => void, until: number) => { f(); ons.push(...r.due(until).filter(e => e.on).map(e => e.t)); };
    run(() => r.clock(0), 1); run(() => r.clock(1), 1.5); run(() => r.reset(1.5), 2); run(() => r.clock(2), 3); run(() => r.clock(3), 4);
    expect(ons).toEqual([0, 2]);
  });

  it('forgets the tempo after a long stop, and ignores glitches', () => {
    expect(rises(2, 10, 2)).toEqual([1, 11]); // 10 s apart is a stopped clock: one short gate each time
    const r = new ClockRatio();
    r.ratio = 1;
    r.clock(1); r.clock(1.0005);
    expect(r.due(5).filter(e => e.on)).toHaveLength(1);
  });

  it('labels every ratio, from ÷16 to ×16', () => {
    expect(RATIOS.map(ratioLabel)).toEqual(['÷16', '÷8', '÷7', '÷6', '÷5', '÷4', '÷3', '÷2', '×1', '×2', '×3', '×4', '×5', '×6', '×7', '×8', '×16']);
  });
});
