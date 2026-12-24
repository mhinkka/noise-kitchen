// Swing: what comes late and by how much, and that triplets, tempo and the way back keep right.
import { describe, expect, it } from 'vitest';
import { barLengths, meterName, meterOf } from '../../src/core/meter';
import { sanitizeSong, songFromPatch } from '../../src/core/song';
import { compactSong, expandSong } from '../../src/core/songShare';
import { nextSpans, playTimeOf, stepsIn, timeOf } from '../../src/core/songTime';
import { isTripletGrid, sanitizeSwing, SWINGS, swung, unswung } from '../../src/core/swing';
import { gridStep, SNAPS } from '../../src/core/timeline';
import { voicePatch } from '../fixtures';

const sixteenths = { unit: 0.25, share: 0.6 }, eighths = { unit: 0.5, share: 2 / 3 };

describe('swung', () => {
  it('makes every second note late and leaves the others', () => {
    const at = [0, 0.25, 0.5, 0.75, 1].map(b => swung(b, sixteenths));
    [0, 0.3, 0.5, 0.8, 1].forEach((b, i) => expect(at[i]).toBeCloseTo(b));
    expect(swung(3.5, eighths)).toBeCloseTo(3 + 2 / 3);
    expect(swung(0.25)).toBe(0.25);
  });

  it('leaves triplets alone, also when their places were rounded', () => {
    for (const b of [1 / 3, 2 / 3, 1 / 6, 0.3333, 5.6667]) expect(swung(b, eighths)).toBe(b);
    expect(['third', 'sixth', 'quarter', 'bar'].map(s => isTripletGrid(gridStep(s as 'third', 3.5)))).toEqual([true, true, false, false]);
  });

  it('keeps the order of notes, and can be taken out again', () => {
    for (const s of SWINGS.flatMap(g => g.choices.map(c => c.swing))) {
      let last = -1;
      for (let b = 0; b < 4; b += 1 / 32) {
        const played = swung(b, s);
        expect(played).toBeGreaterThan(last);
        expect(unswung(played, s)).toBeCloseTo(b);
        last = played;
      }
    }
  });
});

describe('a song that swings', () => {
  it('plays notes and steps late, but keeps its playhead and its pulses even', () => {
    const [span] = nextSpans({ beat: 0, time: 10, jump: true }, 11, { bpm: 60, swing: sixteenths }).spans;
    expect(timeOf(span, 0.25)).toBeCloseTo(10.25);
    expect(playTimeOf(span, 0.25)).toBeCloseTo(10.3);
    const steps = stepsIn(span, 4);
    expect(steps.map(s => Math.round(s.t * 100) / 100)).toEqual([10, 10.3, 10.5, 10.8]);
    expect(steps.map(s => Math.round(s.dur * 100) / 100)).toEqual([0.3, 0.2, 0.3, 0.2]);
    expect(new Set(stepsIn(span, 12).map(s => s.dur)).size).toBe(1);
  });

  it('keeps its swing when it is saved or shared, and drops a broken one', () => {
    const s = { ...songFromPatch(voicePatch()), swing: eighths };
    expect(sanitizeSong(JSON.parse(JSON.stringify(s)))!.swing).toEqual(eighths);
    expect(expandSong(JSON.parse(JSON.stringify(compactSong(s))))!.swing).toEqual(eighths);
    expect([null, {}, { unit: 0.3, share: 0.6 }, { unit: 0.5, share: 0.5 }, { unit: 0.5, share: 'x' }].map(sanitizeSwing)).toEqual(Array(5).fill(undefined));
    expect(sanitizeSwing({ unit: 0.5, share: 9 })!.share).toBeLessThan(0.75);
  });
});

describe('bars and grids', () => {
  it('writes a bar as musicians do', () => {
    expect([4, 3.5, 3, 6, 1.75].map(meterName)).toEqual(['4/4', '7/8', '3/4 or 6/8', '6/4 or 12/8', '7/16']);
    expect(meterOf(2.5)).toEqual({ beats: 5, unit: 8 });
  });

  it('offers the bar a song has, also an unusual one', () => {
    expect(barLengths(4)).toHaveLength(10);
    expect(barLengths(3.75)).toContain(3.75);
  });

  it('has a size for every grid', () => {
    for (const s of SNAPS) expect(gridStep(s.id, 4) > 0).toBe(s.id !== 'off');
  });
});
