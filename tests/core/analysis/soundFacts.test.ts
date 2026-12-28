// What is measured in a sound: its note and its facts, on sounds whose frequencies are known.
import { describe, expect, it } from 'vitest';
import { lookAt, pitchOf } from '../../../src/core/analysis/pitch';
import { hzOf, noteOf } from '../../../src/core/analysis/scale';
import { loopJump, OCTAVES, soundFacts } from '../../../src/core/analysis/soundFacts';
import { noise, RATE, saw, sine, sound } from './sounds';

describe('the note of a sound', () => {
  it('is right to a cent or two from the lowest bass to high tones', () => {
    for (const [hz, wave] of [[32.7, sine], [32.7, saw], [82, saw], [220, sine], [441, saw], [1234, saw], [3000, sine], [3000, saw]] as const) {
      const p = pitchOf(sound(0.6, wave(hz)), RATE)!;
      expect(Math.abs(p.note - noteOf(hz)), `${hz}`).toBeLessThan(0.03);
      expect(p.sure).toBe(true);
    }
  });

  it('is found also where its lowest partial is missing', () => {
    const p = pitchOf(sound(0.6, t => [2, 3, 4, 5].reduce((v, n) => v + 0.2 * Math.sin(2 * Math.PI * 98 * n * t), 0)), RATE)!;
    expect(p.note).toBeCloseTo(noteOf(98), 1);
  });

  it('is found in the few samples of an old module', () => {
    expect(lookAt(sound(0.03, saw(262), 8363), 8363)!.note).toBeCloseTo(noteOf(262), 0);
  });

  it('is not claimed for noise, silence or a tune', () => {
    const r = noise();
    expect(pitchOf(sound(0.5, () => r() * 0.5), RATE)).toBeNull();
    expect(pitchOf(new Float32Array(RATE), RATE)).toBeNull();
    const tune = [60, 67, 62, 71, 64];
    expect(pitchOf(sound(2, t => sine(hzOf(tune[Math.floor(t / 0.4)]))(t)), RATE)).toBeNull();
  });

  it('tells a glide, as a kick has', () => {
    let phase = 0;
    const kick = sound(0.4, t => { phase += (50 + 150 * Math.exp(-t * 9)) / RATE; return Math.sin(2 * Math.PI * phase) * 0.8; });
    const p = pitchOf(kick, RATE)!;
    expect(p.sure).toBe(false);
    expect(p.glide).toBeLessThan(-6);
  });
});

describe('the facts of a sound', () => {
  it('take the attack from the first hit, not the loudest', () => {
    const rate = 16000, x = Float32Array.from({ length: rate }, (_, i) => { const at = (i % 4000) / rate; return (i < 4000 ? 0.4 : 0.9) * Math.exp(-30 * at) * Math.sin(2 * Math.PI * 60 * at); });
    expect(soundFacts([x], rate).attack).toBeLessThan(0.02);
  });

  it('tell its ends, attack, decay and where its strength lies', () => {
    const x = sound(1.5, t => (t < 0.2 || t > 1.2 ? 0 : sine(100, 0.5)(t) * Math.min(1, (t - 0.2) / 0.05) * Math.exp(-(t - 0.25) * 6)));
    const f = soundFacts([x], RATE);
    expect(f.before).toBeCloseTo(0.2, 1);
    expect(f.after).toBeCloseTo(0.3, 1);
    expect(f.attack).toBeGreaterThan(0.02);
    expect(f.attack).toBeLessThan(0.06);
    expect(f.decay).toBeCloseTo(0.38, 1);
    expect(f.octaves.indexOf(Math.max(...f.octaves))).toBe(OCTAVES.indexOf(80));
    expect(f.centre).toBeCloseTo(100, -1);
    expect(f.noise).toBeLessThan(0.1);
    expect(f.course).toHaveLength(12);
    expect(f.pitch!.note).toBeCloseTo(noteOf(100), 1);
  });

  it('tell tones from noise, partials, cut tops and width', () => {
    const r = noise(), hiss = soundFacts([sound(0.5, () => r() * 0.5)], RATE);
    expect(hiss.noise).toBeGreaterThan(0.6);
    const two = soundFacts([sound(1, t => sine(300, 0.4)(t) + sine(700, 0.04)(t))], RATE);
    expect(two.partials.map(p => [Math.round(p.hz), Math.round(p.db)])).toEqual([[300, 0], [700, -20]]);
    expect(soundFacts([sound(0.5, t => Math.max(-1, Math.min(1, sine(200, 1.5)(t))))], RATE).clipped).toBeGreaterThan(100);
    const l = sound(0.3, sine(200)), q = sound(0.3, sine(310));
    expect(soundFacts([l, l], RATE).alike).toBeCloseTo(1);
    expect(Math.abs(soundFacts([l, q], RATE).alike!)).toBeLessThan(0.1);
  });

  it('tell how far a loop jumps, and hold for silence and a handful of samples', () => {
    const x = sound(1, sine(100)), round = RATE / 100;
    expect(loopJump(x, { from: 0, to: round * 10 })).toBeLessThan(0.02);
    expect(loopJump(x, { from: 0, to: round * 10 + round / 4 })).toBeGreaterThan(0.5);
    expect(soundFacts([new Float32Array(1000)], RATE)).toMatchObject({ loudness: -Infinity, pitch: null });
    expect(soundFacts([sound(0.004, sine(1000), 8000)], 8000).peak).toBeCloseTo(0.5, 1);
  });
});
