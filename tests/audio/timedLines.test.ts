// Knobs marked timed (DELAY Time): a line moves them in straight slopes, with the time each value is due, rather than a step at every tick.
import { describe, expect, it } from 'vitest';
import { Automation, type SongPlace } from '../../src/audio/automation';
import { param } from '../../src/core/params';
import { getDef } from '../../src/modules';

const TICK = 0.025;
/** A song that plays at one beat a second from time 0. */
const song = { playing: true, beatOf: (t: number) => t, tempo: { swing: undefined } } as unknown as SongPlace;

describe('timed knobs', () => {
  it('get the value due at the next tick, with its time; others the value in the middle of the tick, without', () => {
    const got: [string, number | undefined, number | undefined][] = [];
    const auto = new Automation(song, () => ({ drive: (p, v, at) => { got.push([p, v, at]); } }), TICK);
    const RISE: [number, number][] = [[0, 0], [10, 1]];
    auto.setLines([
      { module: 'm', pd: param('time', 'Time', 0, 1, 0, { timed: true }), points: RISE },
      { module: 'm', pd: param('level', 'Level', 0, 1, 0), points: RISE },
    ], [], 1);
    got.length = 0;
    auto.advance(2);
    expect(got[0][0]).toBe('time');
    expect(got[0][1]).toBeCloseTo((2 + TICK) / 10, 9);
    expect(got[0][2]).toBeCloseTo(2 + TICK, 9);
    expect(got[1][0]).toBe('level');
    expect(got[1][1]).toBeCloseTo((2 + TICK / 2) / 10, 9);
    expect(got[1][2]).toBeUndefined();
  });

  it('marks DELAY Time, where phase 1 heard the steps', () => {
    expect(getDef('delay').params.find(p => p.id === 'time')?.timed).toBe(true);
  });
});
