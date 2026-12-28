// How alike two sounds are: that the number goes up as a sound comes nearer in tone, course and attack, and that the words say which way it is off.
import { describe, expect, it } from 'vitest';
import { likeness, soundPrint } from '../../../src/core/analysis/likeness';

const RATE = 22050;
/** A note of harmonics that get weaker by `dark` with each: attack, and the time it takes to fall to a third, in seconds. */
function note({ dark = 1, attack = 0.005, decay = 0.5, secs = 1.5, gain = 0.5, noise = 0, rate = RATE } = {}) {
  let seed = 1;
  // Exactly so many samples go into one wave at this pitch, so one is worked out and repeated
  const hz = 220.5, turn = rate / hz;
  const wave = Float64Array.from({ length: turn }, (_, i) => { let v = 0; for (let n = 1; n * hz < 9000; n++) v += Math.sin((2 * Math.PI * n * i) / turn) / n ** dark; return v; });
  const rand = () => { seed = (seed * 16807) % 2147483647; return seed / 1073741824 - 1; };
  return Float32Array.from({ length: Math.round(secs * rate) }, (_, i) => {
    const t = i / rate;
    return (wave[i % turn] * (1 - noise) + rand() * noise) * gain * Math.min(1, t / attack) * Math.exp(-t / decay) * 0.4;
  });
}
const prints = new Map<Float32Array, ReturnType<typeof soundPrint>>();
/** The print of a sound at the usual rate, made once: most sounds here are compared to the same one. */
const printOf = (x: Float32Array) => { if (!prints.has(x)) prints.set(x, soundPrint(x, RATE)); return prints.get(x)!; };
const alike = (a: Float32Array, b: Float32Array, rate = RATE) => likeness(printOf(a), soundPrint(b, rate)!);

describe('likeness', () => {
  const target = note();
  it('is 100 for the same sound, whatever its level, its sample rate and the silence before it', () => {
    expect(alike(target, target)).toMatchObject({ score: 100, differs: [] });
    expect(alike(target, note({ gain: 0.1 })).score).toBeGreaterThan(98);
    expect(alike(target, note({ rate: 44100 }), 44100).score).toBeGreaterThan(90);
    expect(alike(target, Float32Array.from([...new Float32Array(3000), ...target])).score).toBeGreaterThan(95);
  });
  it('goes up as the tone, the course or the attack comes nearer', () => {
    const rises = (all: number[]) => all.every((v, i) => !i || v > all[i - 1]);
    for (const row of [[3, 1.5, 1.1].map(dark => ({ dark })), [0.05, 0.12, 0.4].map(decay => ({ decay })), [0.3, 0.1, 0.01].map(attack => ({ attack })), [0.8, 0.15, 0.03].map(noise => ({ noise }))]) {
      const scores = row.map(o => alike(target, note(o)).score);
      expect(rises(scores), JSON.stringify({ row, scores })).toBe(true);
      expect(scores[0]).toBeLessThan(75);
    }
  });
  it('tells which way it is off', () => {
    const words = (o: Parameters<typeof note>[0]) => alike(target, note(o)).differs.map(d => d.text).join('; ');
    expect(words({ dark: 2.5 })).toMatch(/dB less (2 to 6 kHz|above 6 kHz)/);
    expect(words({ decay: 0.1 })).toContain('dies away sooner');
    expect(words({ attack: 0.15 })).toMatch(/attack .* slower/);
    expect(words({ noise: 0.6 })).toContain('noisier');
  });
  it('does not count what comes after a recording was cut off', () => {
    const cut = target.subarray(0, Math.round(0.4 * RATE)), scores = [note(), note({ secs: 3 })].map(x => alike(cut, x).score);
    expect(Math.min(...scores)).toBeGreaterThan(80);
  });
  it('compares bars of music by their average, and says nothing of silence', () => {
    const l = likeness(soundPrint(target, RATE, true)!, soundPrint(note({ dark: 2 }), RATE, true)!);
    expect(l.course).toBeUndefined();
    expect(l.score).toBeLessThan(80);
    expect(soundPrint(new Float32Array(5000), RATE)).toBeNull();
  });
});
