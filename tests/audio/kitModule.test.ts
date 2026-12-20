// What KIT does with notes: it carries them to its processor as voltages, and reports those played by hand.
import { beforeAll, expect, it } from 'vitest';
import type { AudioHost } from '../../src/audio/AudioModule';
import { KitAudio } from '../../src/modules/kit';
import { FakeContext, installFakeAudio } from './fakeAudio';

beforeAll(() => installFakeAudio());

it('reports live notes with their ends, and leaves the track’s out', () => {
  const told: [number, number][] = [];
  const host = { ctx: new FakeContext(), resume() { /* nothing */ }, track() { /* nothing */ }, notePlayed: (_m: string, n: number, vel: number) => told.push([n, vel]) };
  const k = new KitAudio(host as unknown as AudioHost, 'k', {});
  k.noteOn(36, 0.5, 1);
  k.noteOn(38, 0.7, 1, 'track');
  k.noteOff(38, 2, 'track');
  k.noteOff(36, 2);
  k.noteOn(42, 0.6, 3);
  k.release();
  expect(told).toEqual([[36, 0.5], [36, 0], [42, 0.6], [42, 0]]);
});
