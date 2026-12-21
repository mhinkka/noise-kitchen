// Editing the points of a knob's line: what a press meets, and what adding, moving and removing points gives.
import { describe, expect, it } from 'vitest';
import type { Line } from '../../src/core/automation';
import { addPoint, fromHeights, metAt, movePoints, pointsIn, removePoints, setPoints, toHeights } from '../../src/core/linePoints';
import { param, toggle } from '../../src/core/params';

const level = param('x', 'Level', 0, 1, 0.5), cutoff = param('c', 'Cutoff', 20, 20000, 1000, { exp: true }), hold = toggle('h', 'Hold');
const LINE: Line = [[0, 0], [4, 1], [8, 0.5]];
const SCALE = { zoom: 10, height: 50 };
const met = (beat: number, travel: number, points = LINE, pd = level) => metAt(points, pd, { beat, travel }, SCALE, 8, 5);

describe('metAt', () => {
  it('finds the nearest point within reach', () => {
    expect(met(4.5, 0.95)).toEqual({ point: 1 });
    expect(met(0.3, 0)).toEqual({ point: 0 });
    expect(metAt([[0, 0], [0.4, 0]], level, { beat: 0.3, travel: 0 }, SCALE, 8, 5)).toEqual({ point: 1 });
  });
  it('finds the piece between two points, and the level ends beside them', () => {
    expect(met(2, 0.5)).toEqual({ piece: [0, 1] });
    expect(met(2, 0.8)).toBeNull();
    expect(met(20, 0.52)).toEqual({ piece: [2] });
    expect(metAt([[4, 0.5]], level, { beat: 1, travel: 0.5 }, SCALE, 8, 5)).toEqual({ piece: [0] });
  });
  it('takes a switch to stay where it is until its next point', () => {
    expect(met(2, 0, [[0, 0], [4, 1]], hold)).toEqual({ piece: [0] });
    expect(met(2, 0.5, [[0, 0], [4, 1]], hold)).toBeNull();
  });
});

describe('addPoint', () => {
  it('puts a point in its place, at a height or on the line', () => {
    expect(addPoint(LINE, level, { beat: 6, travel: 0.1 })).toEqual({ points: [[0, 0], [4, 1], [6, 0.1], [8, 0.5]], picked: [2] });
    expect(addPoint(LINE, level, { beat: 2, travel: 0.6 }, { onLine: true }).points[1]).toEqual([2, 0.5]);
    expect(addPoint([[0, 20]], cutoff, { beat: 1, travel: 0.5 }).points[1][1]).toBeCloseTo(632.5, 0);
    expect(addPoint(LINE, level, { beat: -3, travel: 4 }).points[1]).toEqual([0, 1]);
  });
  it('makes a jump on the beat of another point, before or after it', () => {
    expect(addPoint(LINE, level, { beat: 4, travel: 0.2 }).points.slice(1, 3)).toEqual([[4, 1], [4, 0.2]]);
    expect(addPoint(LINE, level, { beat: 4, travel: 0.2 }, { before: true })).toMatchObject({ points: [[0, 0], [4, 0.2], [4, 1], [8, 0.5]], picked: [1] });
  });
});

describe('movePoints', () => {
  it('moves points by beats and by travel, also past others', () => {
    expect(movePoints(LINE, [1], level, 1, -0.5)).toEqual({ points: [[0, 0], [5, 0.5], [8, 0.5]], picked: [1] });
    expect(movePoints(LINE, [0], level, 6, 0)).toEqual({ points: [[4, 1], [6, 0], [8, 0.5]], picked: [1] });
    expect(movePoints([[0, 200]], [0], cutoff, 0, 1 / 3).points[0][1]).toBeCloseTo(2000, 0);
  });
  it('keeps the shape of a group at the start of the song and at the ends of the travel', () => {
    expect(movePoints(LINE, [1, 2], level, -6, 0.4)).toEqual({ points: [[0, 0], [0, 1], [4, 0.5]], picked: [1, 2] });
    expect(movePoints(LINE, [1, 2], level, 0, -2).points).toEqual([[0, 0], [4, 0.5], [8, 0]]);
  });
  it('steps with the knob, and leaves a line alone with nothing picked', () => {
    expect(movePoints([[0, 0]], [0], hold, 0, 0.6).points).toEqual([[0, 1]]);
    expect(movePoints(LINE, [], level, 1, 1).points).toBe(LINE);
  });
});

describe('the other edits', () => {
  it('remove points, set their values, and find those in a box', () => {
    expect(removePoints(LINE, [0, 2])).toEqual([[4, 1]]);
    expect(setPoints(LINE, [0, 2], level, 7)).toEqual([[0, 1], [4, 1], [8, 1]]);
    expect(pointsIn(LINE, level, { beat: 9, travel: 0.4 }, { beat: 3, travel: 1.2 })).toEqual([1, 2]);
  });
  it('carry a line over to another knob at the same heights', () => {
    const there = fromHeights(toHeights(LINE, level), cutoff);
    expect(there.map(p => p[1])).toEqual([20, 20000, expect.closeTo(632.456, 2)]);
  });
});
