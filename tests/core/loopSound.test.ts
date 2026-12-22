// Loops written out for the browser to play forwards.
import { expect, it } from 'vitest';
import { fitLoop, placeInLoop, writeOut } from '../../src/core/loopSound';

const sound = Float32Array.from([1, 2, 3, 4, 5, 6, 7]), loop = { from: 2, to: 5, kind: 'both' as const };

it('go to and fro with both ends played twice', () => {
  const o = writeOut([sound], 100, loop)!; // 100 a second: 50 ms are 5 samples, one round of 6 is enough
  expect([o.from, o.to]).toEqual([2, 8]);
  expect(Array.from(o.channels[0])).toEqual([1, 2, 3, 4, 5, 5, 4, 3, 3]);
});

it('are repeated until they last 50 ms, and left alone when they do', () => {
  const o = writeOut([sound, sound], 200, { ...loop, kind: 'forward' })!;
  expect([o.from, o.to, o.channels.length]).toEqual([2, 14, 2]);
  expect(Array.from(o.channels[1])).toEqual([1, 2, 3, 4, 5, 3, 4, 5, 3, 4, 5, 3, 4, 5, 3]);
  expect(writeOut([sound], 60, { ...loop, kind: 'forward' })).toBeNull();
});

it('are kept within the sound', () => {
  expect(fitLoop(loop, 4)).toEqual({ ...loop, to: 4 });
  expect(fitLoop(loop, 2)).toBeUndefined();
  expect([1, 4, 5, 7, 8, 10].map(i => placeInLoop(i, loop))).toEqual([1, 4, 4, 2, 2, 4]);
});
