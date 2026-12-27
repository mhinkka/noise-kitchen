// How loud a sound is in bands of pitch.
import { expect, it } from 'vitest';
import { soundBands } from '../../src/core/analysis/soundBands';

it('puts a tone in the band of its pitch, higher ones further up, and never tells more than 1', () => {
  const at = (hz: number, loud = 255) => {
    const bins = new Uint8Array(2048);
    bins[Math.round(hz / (24000 / 2048))] = loud;
    const out = soundBands(bins, 48000, new Float32Array(24));
    expect(Math.max(...out)).toBeLessThanOrEqual(1);
    return out.indexOf(Math.max(...out));
  };
  expect(at(41)).toBeLessThan(2);
  expect(at(13000)).toBe(23);
  // An octave is as wide everywhere
  expect(Math.abs(at(4000) - at(2000) - (at(2000) - at(1000)))).toBeLessThanOrEqual(1);
  expect([...soundBands(new Uint8Array(2048), 48000, new Float32Array(4))]).toEqual([0, 0, 0, 0]);
});
