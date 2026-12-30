// The note that a drum of KIT is heard at.
import { expect, it } from 'vitest';
import { semitonesTo } from '../../src/core/pitchOf';
import { drumPitch } from '../../src/ui/kit/drumPitch';

it('tunes to a typed note exactly, also from between two notes', () => {
  expect([semitonesTo(36, 'd2'), semitonesTo(32.68, 'A1'), semitonesTo(60, 'Bb3')]).toEqual([2, 0.32, -2]);
  expect([semitonesTo(36, '3'), semitonesTo(36, '+3 st'), semitonesTo(36, 'H2')]).toEqual([undefined, undefined, undefined]);
});

it('tells the note of an instrument, a drum or none for noise, with the tuning of the kit', () => {
  const at = (sounds: Parameters<typeof drumPitch>[0], note: number, tune = 0, missing = false) => { const p = drumPitch(sounds, note, tune, missing); return p === undefined ? undefined : Math.round(p); };
  const taiko = { 41: { sample: 's', made: { name: 'Taiko drum', pitch: 36 } } };
  expect([at(taiko, 41), at(taiko, 41, 2)]).toEqual([36, 38]);
  expect([at(undefined, 36), at(undefined, 36, 12), at({ 56: { drum: 36 } }, 56)]).toEqual([33, 45, 33]); // 54 Hz
  expect([at(undefined, 56), at(undefined, 39), at(undefined, 42)]).toEqual([73, undefined, undefined]); // cowbell, clap, hi-hat
  expect(at({ 36: { sample: 'gone' } }, 36, 0, true)).toBe(33);
  expect(at({ 36: { sample: 'nameless' } }, 36)).toBeUndefined();
});
