// Modules that tell ahead what their outputs will be, for MULTI, which must know a note's pitch and start before it sounds.
import { beforeAll, expect, it } from 'vitest';
import type { AudioModule } from '../../src/audio/AudioModule';
import { getSpec } from '../../src/modules';
import type { ModType } from '../../src/core/types';
import { FakeContext, installFakeAudio } from './fakeAudio';

beforeAll(() => installFakeAudio());

const make = <T extends AudioModule>(type: ModType, over: object = {}): T => {
  const { audio, def } = getSpec(type);
  const host = { ctx: new FakeContext(), song: { running: false, on: false, steps: () => [] }, resume() {}, track() {}, notePlayed() {}, emitGate() {}, sourceVolts: () => undefined, ...over };
  return new audio(host as never, type, Object.fromEntries(def.params.map(p => [p.id, p.def]))) as T;
};

it('KEYS tells its modulation as well as its pitches', () => {
  const k = make<AudioModule & { control(k: string, v: number, t: number, s: string): void; noteOn(n: number, v: number, t: number, s: string): void }>('keys');
  expect(k.plannedVolts('mod', 0, 1)).toBe(0);
  k.control('mod', 0.25, 1, 'track');
  k.control('mod', 0.5, 2, 'track');
  k.noteOn(72, 1, 2, 'track');
  expect([0.5, 1, 1.9, 2].map(t => k.plannedVolts('mod', 0, t))).toEqual([0, 2.5, 2.5, 5]);
  expect(k.plannedVolts('pv', 0, 2)).toBe(1);
});

it('MULT passes on what is planned at the input it copies', () => {
  const m = make('mult', { sourceVolts: (_m: string, port: string, voice: number, t: number) => (port === 'ina' ? 1 : 2) + voice * 10 + t });
  expect([m.plannedVolts('a2', 1, 5), m.plannedVolts('b1', 0, 5)]).toEqual([16, 6]);
  m.setPatched('inb', true);
  expect(m.plannedVolts('b1', 0, 5)).toBe(7);
});

it('SEQ-3 tells the values of its rows', () => {
  const s = make('seq3');
  s.init();
  expect(s.plannedVolts('cv1', 0, 1)).toBeTypeOf('number');
  expect(s.plannedVolts('trig', 0, 1)).toBeUndefined();
});
