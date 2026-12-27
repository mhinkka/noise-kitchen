// The sounds of a recording that stand alone: which moments are taken, how they are cut and looped, and the instrument made of them.
import { describe, expect, it } from 'vitest';
import { CLEAR_DRUM, drumsAlone, notesAlone } from '../../../src/core/analysis/aloneHeard';
import type { HeardNote } from '../../../src/core/analysis/partsHeard';
import { pitchOf } from '../../../src/core/analysis/pitch';
import { steadyLoop } from '../../../src/core/analysis/steadyLoop';
import { loopJump } from '../../../src/core/analysis/soundFacts';
import { chosenSounds, soundFile, soundsAbout, soundsInstrument } from '../../../src/core/recordedSounds';
import { readWav } from '../../../src/core/wavFile';
import { noise, saw, sine, sound } from './sounds';

const RATE = 24000, hz = (n: number) => 440 * 2 ** ((n - 69) / 12), at = (when: number, secs: number, f: (t: number) => number) => (t: number) => (t >= when && t < when + secs ? f(t - when) : 0);
const all = (...parts: ((t: number) => number)[]) => sound(4, t => parts.reduce((v, p) => v + p(t), 0), RATE), hiss = noise();
const kick = (t: number) => 0.8 * Math.sin(2 * Math.PI * (52 * t + 2.5 * (1 - Math.exp(-t * 45)))) * Math.exp(-t * 20), snare = (t: number) => 0.5 * hiss() * Math.exp(-t * 20);
const note = (when: number, pitch: number, secs = 0.1): HeardNote => ({ at: when, secs, pitch, vel: 0.8 });

describe('drums that stand alone', () => {
  const chord = (t: number) => 0.2 * (sine(330)(t) + sine(415)(t) + sine(494)(t));
  const x = all(at(0.5, 0.5, kick), at(1.5, 0.5, kick), at(2.5, 0.5, kick), at(3.2, 0.5, snare), at(0.5, 0.6, chord), at(2.3, 0.7, chord));
  const [k, s] = drumsAlone([x], RATE, [note(0.5, 36), note(1.5, 36), note(2.5, 36), note(3.2, 38)]);
  it('are taken where nothing else sounds, before the others', () => {
    expect(k.pitch).toBe(36);
    expect(k.moments[0].at).toBe(1.5);
    expect(k.moments[0].clear).toBeGreaterThan(CLEAR_DRUM);
    expect(k.moments.slice(1).every(m => m.clear < CLEAR_DRUM)).toBe(true);
    expect(s.moments).toHaveLength(1);
  });
  it('make a kit with a key for each, as loud beside each other as they were', () => {
    const chosen = chosenSounds([k, s], { 36: 1 });
    expect(chosen[0].moment).toBe(k.moments[1]);
    expect(soundsAbout('drums', chosen)).toMatch(/^Some/);
    const { zones } = soundsInstrument('drums', 'Kit', chosenSounds([k, s]), ['a', 'b']).modules.find(m => m.type === 'multi')!.multi!;
    expect(zones.map(z => [z.sample, z.low, z.high, z.root])).toEqual([['a', 36, 36, 36], ['b', 38, 38, 38]]);
    expect(Math.max(...zones.map(z => z.gain))).toBe(1);
    expect(zones[1].gain).toBeLessThan(0.9);
  });
  it('let one hi-hat play for the other where only one was heard', () => {
    const [hat] = drumsAlone([all(at(1, 0.1, t => 0.3 * hiss() * Math.exp(-t * 60)))], RATE, [note(1, 42)]), m = soundsInstrument('drums', 'Kit', chosenSounds([hat]), ['h']).modules.find(x => x.type === 'multi')!.multi!;
    expect([m.zones[0].low, m.zones[0].high]).toEqual([42, 46]);
  });
});

describe('notes that stand alone', () => {
  const bass = (n: number) => (t: number) => saw(hz(n), 0.3)(t) * Math.min(1, t * 200, (0.8 - t) * 100);
  const x = all(at(0.2, 0.8, bass(40)), at(1.2, 0.8, bass(40)), at(2.2, 0.8, bass(45)), at(1.2, 0.8, t => 0.3 * (sine(hz(64) * 1.19)(t) + sine(hz(67))(t))));
  const found = notesAlone([x, x], RATE, [note(0.2, 40, 0.8), note(1.2, 40, 0.8), note(2.2, 45, 0.8)], []);
  it('are the clearest of each pitch, in tune, and go on in a loop without a click', () => {
    expect(found.map(f => f.pitch)).toEqual([40, 45]);
    expect(found[0].moments[0].at).toBe(0.2);
    for (const { pitch, moments: [m] } of found) {
      expect(m.note).toBeCloseTo(pitch, 1);
      expect(m.loop).toBeDefined();
      const round = [...m.channels[0].slice(0, m.loop!.to), ...m.channels[0].slice(m.loop!.from, m.loop!.to)];
      expect(pitchOf(Float32Array.from(round), RATE, m.loop!.from)!.note).toBeCloseTo(pitch, 1);
      expect(loopJump(m.channels[0], m.loop!)).toBeLessThan(0.2);
    }
  });
  it('are kept with their loop and note, and share the keys between them', () => {
    const chosen = chosenSounds(found), wav = readWav(soundFile(chosen[0], RATE))!, { zones } = soundsInstrument('bass', 'Low', chosen, ['a', 'b']).modules.find(m => m.type === 'multi')!.multi!;
    expect(wav).toMatchObject({ rate: RATE, root: 40, loop: chosen[0].moment.loop });
    expect(zones.map(z => [z.low, z.high, z.root])).toEqual([[0, 42, 40], [43, 127, 45]]);
    expect(zones[0].loop).toEqual(chosen[0].moment.loop);
  });
  it('are none where drums cut them short, and have no loop where they die away', () => {
    expect(notesAlone([x], RATE, [note(0.2, 40, 0.8)], [0.3])).toEqual([]);
    const plucked = sound(1, t => saw(hz(45), 0.4)(t) * Math.exp(-t * 14), RATE);
    expect(steadyLoop(plucked, [plucked], RATE, 45)).toBeUndefined();
  });
});
