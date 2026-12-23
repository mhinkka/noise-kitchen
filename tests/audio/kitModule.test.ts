// What KIT does with notes: it carries them to its processor as voltages, and reports those played by hand.
import { beforeAll, expect, it, vi } from 'vitest';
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

it('holds a note played by hand long enough for a sound thread that is past its time, and one of the song only for a moment', () => {
  const set: [number, number][] = [];
  const spy = vi.spyOn(KitAudio.prototype as unknown as { constant(): object }, 'constant')
    .mockImplementation(() => ({ connect() { /* nothing */ }, offset: { setValueAtTime: (v: number, t: number) => set.push([v, t]) } }));
  const k = new KitAudio({ ctx: new FakeContext(), resume() { /* nothing */ }, track() { /* nothing */ }, notePlayed() { /* nothing */ } } as unknown as AudioHost, 'k', {});
  /** How long a note is on its lane, and its voltage. */
  const sent = (source: 'live' | 'preview' | 'track') => { set.length = 0; k.noteOn(36, 0.8, 1, source); return { held: set[1][1] - set[0][1], volts: set[0][0] }; };
  for (const source of ['live', 'preview'] as const) expect(sent(source).held, source).toBeGreaterThan(0.1);
  expect(sent('track').held).toBeLessThan(0.002);
  // The same drum by hand and from the song are never one voltage, which would strike once
  expect(sent('live').volts).not.toBe(sent('track').volts);
  expect(sent('live').volts).toBeCloseTo(36.4, 3);
  spy.mockRestore();
});
