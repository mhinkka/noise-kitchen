// The waves of a MULTI's samples where a clip's notes play them.
import { expect, it } from 'vitest';
import { makeModule } from '../../src/core/patch';
import { columnsPath, noteColumns, noteSoundOf, playsPitches, type NoteSound, type SampleOutline } from '../../src/core/noteWave';
import type { Zone } from '../../src/core/multi';
import type { Patch } from '../../src/core/types';

const zone = (o: Partial<Zone> = {}): Zone => ({ sample: 's', low: 0, high: 127, root: 60, cents: 0, gain: 1, pan: 0, ...o });
const sound = (o: Partial<NoteSound> = {}, z: Partial<Zone> = {}): NoteSound => ({ multi: { zones: [zone(z)] }, pitch: 0, rel: 1e-9, several: true, vel: true, ...o });
/** One second, 1 in its first half and 0.5 in its second. */
const outline: SampleOutline = { values: Float32Array.from({ length: 200 }, (_, i) => (i % 2 ? 1 : -1) * (i < 100 ? 1 : 0.5)), bins: 100, secs: 1, channels: 2, fileRate: 1000 };
const note = (start: number, end: number, pitch = 60, vel = 1) => ({ pitch, vel, start, end });
// 60 bpm, so that a beat is a second, and ten columns to the beat
const draw = (s: NoteSound, notes: ReturnType<typeof note>[], beats = 3) => [...noteColumns(s, notes, id => (id === 's' ? outline : undefined), { bpm: 60 }, 0, beats * 10, 10).hi].map(v => +v.toFixed(2));
const run = (n: number, v: number) => Array<number>(n).fill(v);

it('draws a sample where its note is, until the note or the sample ends', () => {
  expect(draw(sound(), [note(1, 3)])).toEqual([...run(10, 0), ...run(5, 1), ...run(5, 0.5), ...run(10, 0)]);
  expect(draw(sound(), [note(0, 0.7, 60, 0.5)], 1)).toEqual([...run(5, 0.5), ...run(2, 0.25), ...run(3, 0)]);
});

it('plays faster higher up, round a loop, and gives way to the next note where one sounds at a time', () => {
  expect(draw(sound(), [note(0, 1, 72)], 1)).toEqual([...run(2, 1), 1, ...run(2, 0.5), ...run(5, 0)]);
  expect(draw(sound({}, { loop: { from: 500, to: 1000, kind: 'forward' } }), [note(0, 3)])).toEqual([...run(5, 1), ...run(25, 0.5)]);
  const two = [note(0, 0.2, 60), note(0.3, 0.4, 60, 0.4)];
  expect(draw(sound({ rel: 10, several: false }), two, 1)[4]).toBeCloseTo(0.4);
  expect(draw(sound({ rel: 10 }), two, 1)[4]).toBeGreaterThan(0.9);
});

it('draws nothing where it is silent', () => {
  expect(columnsPath({ lo: Float32Array.of(0, -1, 0, 0), hi: Float32Array.of(0, 0.5, 0, 0.2) })).toBe('M1 -50H2V100L1 100ZM3 -20H4V0L3 0Z');
});

it('is for a MULTI that takes the notes as they are and is all that sounds', () => {
  const multi = { ...makeModule('multi', 'm', {}), multi: { zones: [zone()] } }, cable = (id: string, m: string, p: string, to: string) => ({ id, color: '#fff', from: { m, p }, to: { m: 'm', p: to } });
  const patch: Patch = { modules: [makeModule('keys', 'k', {}), multi], cables: [cable('1', 'k', 'pv', 'voct'), cable('2', 'k', 'pg', 'gate')] };
  expect(noteSoundOf(patch)).toMatchObject({ multi: multi.multi, vel: false });
  expect(noteSoundOf({ ...patch, modules: [...patch.modules, makeModule('vco', 'v', {})] })).toBeUndefined();
  expect(noteSoundOf({ modules: [...patch.modules, makeModule('arp', 'a', {})], cables: [cable('1', 'a', 'v', 'voct'), cable('2', 'k', 'pg', 'gate')] })).toBeUndefined();
  expect([[note(0, 1), note(1, 2)], [note(0, 1), note(1, 2, 62)]].map(n => playsPitches(sound(), n))).toEqual([false, true]);
});
