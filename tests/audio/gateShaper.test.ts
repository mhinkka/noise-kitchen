// The gates that GATE makes of those that come.
import { describe, expect, it } from 'vitest';
import { ADD, GateShaper, KEEP, SET } from '../../src/audio/gateShaper';

/** Everything a shaper sends, as rounded "+time" and "-time". */
const all = (g: GateShaper) => g.take(Infinity).map(e => `${e.quiet ? '~' : e.on ? '+' : '-'}${Math.round(e.t * 1000)}`);

describe('GateShaper', () => {
  it('keeps the length of a gate it delays, however the knob is turned meanwhile', () => {
    const g = new GateShaper();
    g.rise(0, { delay: 0.5, length: 9, mode: KEEP });
    g.fall(0.2, { delay: 0.1, length: 9, mode: KEEP });
    expect(all(g)).toEqual(['+500', '-700']);
  });

  it('delays a quick run of gates longer than the time between them', () => {
    const g = new GateShaper(), s = { delay: 1, length: 1, mode: KEEP };
    for (const t of [0, 0.25, 0.5]) { g.rise(t, s); g.fall(t + 0.125, s); }
    expect(all(g)).toEqual(['+1000', '-1125', '+1250', '-1375', '+1500', '-1625']);
  });

  it('sets the length, whatever that of the gate, and goes on into the next one', () => {
    const g = new GateShaper(), s = { delay: 0, length: 0.4, mode: SET };
    g.rise(0, s); g.fall(0.01, s);
    g.rise(0.3, s); g.fall(2, s);
    expect(all(g)).toEqual(['+0', '+300', '-700']);
  });

  it('adds to the length', () => {
    const g = new GateShaper(), s = { delay: 0.1, length: 0.4, mode: ADD };
    g.rise(0, s); g.fall(0.2, s);
    expect(all(g)).toEqual(['+100', '-700']);
  });

  it('ends a gate that was held while the mode changed', () => {
    const g = new GateShaper();
    g.rise(0, { delay: 0, length: 1, mode: KEEP });
    g.fall(0.5, { delay: 0, length: 1, mode: SET });
    expect(all(g)).toEqual(['+0', '-500']);
  });

  it('hands out only what is due, once, and passes gates left out on quietly', () => {
    const g = new GateShaper(), s = { delay: 0.2, length: 0.1, mode: SET };
    g.rise(0, s); g.rise(0.05, s, true);
    expect(g.take(0.22).map(e => e.on)).toEqual([true]);
    expect(all(g)).toEqual(['~250', '-300']);
  });
});
