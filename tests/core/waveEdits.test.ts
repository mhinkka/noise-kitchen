// Drawn frames of a wavetable: their overtones, and everything the editor does to them.
import { describe, expect, it } from 'vitest';
import { barOf, blendOf, drawnFrame, drawnOver, filledAfter, filledTo, frameMoved, GRID_X, isLinedUp, linedUp, movedAlong, pointMoved, SHAPES, smoothed, strengthOf, turnedRound, withFrames, withoutFrame, withoutPoint, withPoint, withTones } from '../../src/core/waveEdits';
import { asTones, framePartials, heightAt, MAX_FRAMES, MAX_WAVE_POINTS, sanitizeFrame, shapeOf, type Frame, type WavePoint } from '../../src/core/waveFrame';
import { framesOf, preparedWave, type DrawnWave } from '../../src/core/wavetable';
import { waveAt, waveOf } from '../../src/core/wavetableBands';
import { BUILTIN_TABLES } from '../../src/core/wavetables/builtin';

const shape = (id: string) => SHAPES.find(s => s.id === id)!.frame;
const played = (f: Frame) => waveOf(framePartials(f), 2048);
/** The furthest two frames are from each other, leaving out what is near a jump of the first, where overtones ripple. */
function apart(a: Frame, b: Frame) {
  const x = played(a), y = played(b);
  let most = 0;
  for (let i = 0; i < x.length; i++) if (Math.abs(x[(i + 30) % 2048] - x[(i + 2018) % 2048]) < 0.4) most = Math.max(most, Math.abs(x[i] - y[i]));
  return most;
}
const BENT: Frame = { points: [[0, 0.2], [0.3, 0.9], [0.55, -0.4], [0.55, 0.5], [1, -0.7]] };

describe('the overtones of a frame', () => {
  it('are those that are known of simple shapes', () => {
    const saw = framePartials(shape('saw')), square = framePartials(shape('square')), triangle = framePartials(shape('triangle'));
    for (const k of [1, 2, 3, 50, 511]) {
      expect(saw.sin[k]).toBeCloseTo(2 / (Math.PI * k), 9);
      expect(square.sin[k]).toBeCloseTo(k % 2 ? 4 / (Math.PI * k) : 0, 9);
      expect(triangle.sin[k]).toBeCloseTo(k % 2 ? (k % 4 === 1 ? 8 : -8) / (Math.PI * k) ** 2 : 0, 9);
      expect(Math.abs(saw.cos[k]) + Math.abs(square.cos[k]) + Math.abs(triangle.cos[k])).toBeLessThan(1e-9);
    }
  });

  it('give back the shape that was drawn, and survive going to overtones and back', () => {
    const wave = played(BENT), mean = wave.reduce((s, _, i) => s + heightAt(shapeOf(BENT), i / 2048), 0) / 2048;
    for (const x of [0.1, 0.3, 0.45, 0.7, 0.9]) expect(wave[Math.round(x * 2048)] + mean).toBeCloseTo(heightAt(shapeOf(BENT), x), 1);
    expect(apart(BENT, asTones(BENT))).toBeLessThan(0.05);
    const tones: Frame = { tones: [1, 0.4, 0.2], phases: [0, 0.3, 0.8] }, top = Math.max(1, ...played(tones).map(Math.abs)), again = played(drawnFrame(shapeOf(tones)));
    played(tones).forEach((v, i) => { expect(Math.abs(again[i] - v / top)).toBeLessThan(0.02); });
  });

  it('are checked when read back', () => {
    expect(sanitizeFrame({ points: [[0.5, 3], [0, -1], ['a', 1], [2, 0]] })).toEqual({ points: [[0, -1], [0.5, 1], [1, 0]] });
    expect(sanitizeFrame({ tones: [1, NaN, 5, 0, 0], phases: [0, 0, 1] })).toEqual({ tones: [1, 0, 1] });
    for (const bad of [null, 4, {}, { points: [] }, { tones: 'x' }]) expect(sanitizeFrame(bad)).toBeNull();
  });
});

describe('drawing', () => {
  it('replaces what the line passes and nothing else, whichever way it goes', () => {
    for (const [a, b] of [[[0.2, 0.5], [0.4, -0.5]], [[0.4, -0.5], [0.2, 0.5]]] as [WavePoint, WavePoint][]) {
      const p = drawnOver([[0, 1], [1, -1]], a, b);
      expect(heightAt(p, 0.3)).toBeCloseTo(0, 6);
      expect(heightAt(p, 0.1)).toBeCloseTo(0.8, 6);
      expect(heightAt(p, 0.9)).toBeCloseTo(-0.8, 6);
    }
  });

  it('fills whole steps on the grid', () => {
    const p = drawnOver([[0, 0], [1, 0]], [0.01, 0.98], [0.1, 0.98], true);
    expect(heightAt(p, 0.5 / GRID_X)).toBe(1);
    expect(heightAt(p, 1.5 / GRID_X)).toBe(1);
    expect(heightAt(p, 2.5 / GRID_X)).toBe(0);
  });

  it('keeps no more points than it may, and still looks the same', () => {
    let p: WavePoint[] = [[0, 0], [1, 0]];
    const f = (x: number) => 0.8 * Math.sin(x * 60) * Math.cos(x * 13);
    for (let i = 0; i < 900; i++) p = drawnOver(p, [i / 900, f(i / 900)], [(i + 1) / 900, f((i + 1) / 900)]);
    const kept = shapeOf(drawnFrame(p));
    expect(kept.length).toBeLessThanOrEqual(MAX_WAVE_POINTS);
    for (let x = 0; x < 1; x += 0.013) expect(Math.abs(heightAt(kept, x) - f(x))).toBeLessThan(0.02);
  });

  it('adds, moves and removes points, whose ends stay', () => {
    const saw = shapeOf(shape('saw')), added = withPoint(saw, [0.5, 0.9])!;
    expect(added).toEqual({ points: [[0, 1], [0.5, 0.9], [1, -1]], index: 1 });
    expect(pointMoved(added.points, 1, [3, -4])[1]).toEqual([1, -1]);
    expect(pointMoved(added.points, 0, [0.3, 0.2])[0]).toEqual([0, 0.2]);
    expect(withoutPoint(added.points, 1)).toEqual(saw);
    expect(withoutPoint(saw, 0)).toEqual(saw);
  });
});

describe('overtones and tidying', () => {
  it('sets the strength of some and leaves the others', () => {
    const f = asTones(withTones(shape('saw'), new Map([[3, 1], [5, 0]])));
    expect([f.tones[2], f.tones[4]]).toEqual([1, 0]);
    expect(f.tones[1]).toBeCloseTo(1 / Math.PI, 4);
    for (const a of [0.002, 0.02, 0.5, 1]) expect(strengthOf(barOf(a))).toBeCloseTo(a, 9);
    expect(strengthOf(0)).toBe(0);
  });

  it('turns round, moves along and smooths what is drawn and what is made of overtones alike', () => {
    for (const change of [turnedRound, (f: Frame) => movedAlong(f, 0.125), (f: Frame) => movedAlong(f, -0.3)]) expect(apart(change(BENT), change(asTones(BENT)))).toBeLessThan(0.06);
    expect(apart(turnedRound(turnedRound(BENT)), BENT)).toBeLessThan(1e-3);
    expect(apart(movedAlong(movedAlong(BENT, 0.3), -0.3), BENT)).toBeLessThan(1e-3);
    expect(asTones(smoothed(shape('saw'))).tones.length).toBeLessThan(80);
  });

  it('lines up overtones, so that frames do not cancel half-way', () => {
    const a = shape('saw'), b = turnedRound(a);
    expect(blendOf(a, b)).toBeLessThan(0.05);
    expect(blendOf(linedUp(a), linedUp(b))).toBeCloseTo(1, 2);
    expect([isLinedUp(a), isLinedUp(b), isLinedUp(linedUp(b))]).toEqual([true, false, true]);
  });
});

describe('the row of frames', () => {
  const row: Frame[] = [shape('square'), shape('pulse'), shape('sine')];

  it('moves the points of two like shapes, so that a pulse narrows', () => {
    const [, mid] = filledAfter(row, 0, 1) as { points: WavePoint[] }[];
    expect(mid.points[1]).toEqual([0.3, 1]);
  });

  it('fills up evenly, never past its room, and keeps what was there', () => {
    const all = filledTo(row, 40);
    expect(all).toHaveLength(MAX_FRAMES);
    expect([all[0], all[MAX_FRAMES - 1], all.includes(row[1])]).toEqual([row[0], row[2], true]);
    expect(filledTo([row[0]], 9)).toHaveLength(1);
    expect(filledAfter(row, 2, 3)).toEqual(row);
  });

  it('goes from one phase to the other without fading out', () => {
    const a = asTones(shape('saw')), [, mid] = filledAfter([a, turnedRound(a)], 0, 1);
    expect(asTones(mid).tones[0]).toBeCloseTo(a.tones[0], 3);
  });

  it('is rearranged', () => {
    expect(frameMoved(row, 0, 2)).toEqual([row[1], row[2], row[0]]);
    expect(withFrames(row, 0, [row[2]])).toEqual([row[0], row[2], row[1], row[2]]);
    expect(withoutFrame(row, 1)).toEqual([row[0], row[2]]);
    expect(withoutFrame([row[0]], 0)).toHaveLength(1);
  });
});

describe('playing a drawn table', () => {
  it('brings frames to one loudness, unless they are to stay as drawn', () => {
    const frames: Frame[] = [{ tones: [0.1] }, { points: [[0, 0.3], [0.5, 0.3], [0.5, -0.3], [1, -0.3]] }], rms = (w: DrawnWave, at: number) => Math.sqrt(waveAt(preparedWave(w), at, 512).reduce((s, v) => s + v * v, 0) / 512);
    expect(rms({ frames }, 0)).toBeCloseTo(0.5, 1);
    expect(rms({ frames }, 1)).toBeCloseTo(0.5, 1);
    expect(rms({ frames, raw: true }, 0)).toBeCloseTo(0.0707, 3);
    expect(rms({ frames, raw: true }, 1)).toBeCloseTo(0.3, 2);
  });

  it('sounds like the table of the app it was copied from', () => {
    for (const t of BUILTIN_TABLES) {
      const copy = preparedWave({ frames: framesOf(t) }), was = preparedWave({ built: t.id });
      for (const at of [0, 1]) {
        const a = waveAt(was, at, 512), b = waveAt(copy, at, 512), off = Math.sqrt(a.reduce((s, v, i) => s + (v - b[i]) ** 2, 0) / 512);
        expect(off, `${t.id} at ${at}`).toBeLessThan(0.06);
      }
    }
  });
});
