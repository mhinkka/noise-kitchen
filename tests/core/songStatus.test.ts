// Places and lengths as the status bar writes them, also where the bars or the tempo change.
import { describe, expect, it } from 'vitest';
import { exactPlace, lengthInBars, stretchOf, stretchSeconds } from '../../src/core/songStatus';

const FOUR = { beatsPerBar: 4 }, MIXED = { beatsPerBar: 4, meters: [{ beat: 8, beatsPerBar: 3 }] };
const length = (from: number, to: number, bars = FOUR) => lengthInBars({ from, to }, bars);

describe('the status bar', () => {
  it('counts places from the first bar and beat, with a part of a beat in hundredths', () => {
    expect([0, 5, 5.5, 1 / 3, 11.999, -1].map(b => exactPlace(b, FOUR))).toEqual(['1.1', '2.2', '2.2.50', '1.1.33', '4.1', '1.1']);
    expect([8, 11, 13].map(b => exactPlace(b, MIXED))).toEqual(['3.1', '4.1', '4.3']);
  });
  it('counts lengths from nothing, wherever they start', () => {
    expect([length(0, 4), length(3, 4), length(1, 10), length(2.5, 2.75), length(1.3, 5.3), length(0, 3.999), length(6, 6)]).toEqual(['1.0', '0.1', '2.1', '0.0.25', '1.0', '1.0', '0.0']);
  });
  it('counts them in the bars that are there', () => {
    expect([length(0, 14, MIXED), length(8, 12, MIXED), length(4, 11, MIXED)]).toEqual(['4.0', '1.1', '2.0']);
  });
  it('says seconds by the tempo there', () => {
    const tempo = { bpm: 120, tempos: [{ beat: 4, bpm: 60 }] };
    expect(stretchSeconds(tempo, { from: 0, to: 6 })).toBe('4.00 s');
    expect(stretchSeconds(tempo, { from: 4, to: 5 })).toBe('1.00 s');
  });
  it('takes a selection from the start of its first to the end of its last', () => {
    expect(stretchOf([{ start: 4, length: 4 }, { start: 1, length: 1 }, { start: 2, length: 1 }], 8)).toEqual({ from: 9, to: 16 });
    expect(stretchOf([])).toBeUndefined();
  });
});
