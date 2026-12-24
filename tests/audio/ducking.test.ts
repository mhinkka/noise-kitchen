// Ducking on the running engine: the strip of a track listens to that of another, and the sound goes through the gain that ducks it only then.
import { beforeAll, expect, it } from 'vitest';
import { installFakeAudio, type FakeNode } from './fakeAudio';
import { voicePatch } from '../fixtures';
import type { Engine as EngineType } from '../../src/audio/Engine';
import { setDuck, usualDuck } from '../../src/core/ducking';
import { addTrack, removeTrack, songFromPatch } from '../../src/core/song';

let Engine: typeof EngineType;
beforeAll(async () => {
  installFakeAudio();
  ({ Engine } = await import('../../src/audio/Engine'));
});

it('puts the ducking between volume and pan, listens to the other track before its volume, and takes it out again', () => {
  type Strip = { played: FakeNode; fader: FakeNode; panner: FakeNode; ducker?: { stage: FakeNode; dspIn: FakeNode; heard?: unknown; params: Record<string, number> } };
  const engine = new Engine(), s = addTrack(songFromPatch(voicePatch()), voicePatch()), [a, b] = s.tracks.map(t => t.id);
  const strip = (id: string) => (engine as unknown as { buses: Map<string, Strip> }).buses.get(id)!;
  const ducks = setDuck(s, b, usualDuck(s.tracks[0]));
  engine.syncSong(ducks);
  const made = strip(b).ducker!;
  expect(strip(a).ducker).toBeUndefined();
  expect(strip(a).played.connections).toContain(made.dspIn);
  expect(strip(b).fader.connections).toContain(made.stage);
  expect(made.stage.connections).toContain(strip(b).panner);
  engine.syncSong(setDuck(ducks, b, { ...ducks.tracks[1].duck!, depth: 3 }));
  expect(strip(b).ducker).toBe(made); // the same one, set anew
  expect(made.params.depth).toBe(3);
  engine.syncSong(removeTrack(ducks, a));
  expect(strip(b).ducker).toBeUndefined();
  expect(made.stage.disconnected).toBe(true);
});

it('reads the gain sent by the processor as dB', () => {
  const engine = new Engine(), s = addTrack(songFromPatch(voicePatch()), voicePatch()), [a, b] = s.tracks.map(t => t.id);
  engine.syncSong(setDuck(s, b, usualDuck(s.tracks[0])));
  const ducker = (engine as unknown as { buses: Map<string, { ducker?: { tap?: unknown } }> }).buses.get(b)!.ducker!;
  ducker.tap = { read: () => [0.5, 0], destroy() {} }; // a gain of 1 − 0.5
  (engine.ctx as unknown as { state: string }).state = 'running';
  expect(engine.ducked(b)).toBeCloseTo(6.02, 2);
  expect(engine.ducked(a)).toBe(0);
});
