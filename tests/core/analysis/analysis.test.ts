// The rules that measure sound, on sounds whose frequencies are known.
import { describe, expect, it } from 'vitest';
import { Spectrum } from '../../../src/core/analysis/fft';
import { lookAt, pitchOf } from '../../../src/core/analysis/pitch';
import { byteOf, dbOfByte, heat, hzOf, noteOf, pitchText, Rows, ROWS } from '../../../src/core/analysis/scale';
import { loopJump, OCTAVES, soundFacts } from '../../../src/core/analysis/soundFacts';
import { levelAt, oneChannel, spectrogram } from '../../../src/core/analysis/spectrogram';

const RATE = 48000;
const sound = (secs: number, f: (t: number, i: number) => number, rate = RATE) => Float32Array.from({ length: Math.round(secs * rate) }, (_, i) => f(i / rate, i));
const sine = (hz: number, amp = 0.5) => (t: number) => amp * Math.sin(2 * Math.PI * hz * t);
const saw = (hz: number, amp = 0.5) => (t: number) => { let v = 0; for (let n = 1; n * hz < 16000 && n < 40; n++) v += Math.sin(2 * Math.PI * hz * n * t) / n; return v * amp; };
/** Noise that is the same at every run. */
const noise = () => { let s = 1; return () => { s = (s * 16807) % 2147483647; return s / 1073741823.5 - 1; }; };

describe('a spectrum', () => {
  it('tells the level of a tone, at any size', () => {
    for (const size of [256, 1024, 16384]) {
      const s = new Spectrum(size), bin = size / 16, out = s.amplitudes(sound(1, sine((bin * RATE) / size, 0.5)), 0, new Float32Array(s.bins));
      expect(out[bin]).toBeCloseTo(0.5, 4);
      expect(out[bin * 2]).toBeLessThan(1e-5);
    }
  });

  it('adds up to the mean square of the sound', () => {
    const r = noise(), x = sound(1, () => r() * 0.3), s = new Spectrum(8192), e = s.energies(x, 1000, new Float32Array(s.bins));
    expect(Math.sqrt(e.reduce((a, b) => a + b, 0))).toBeCloseTo(0.3 / Math.sqrt(3), 1);
  });
});

describe('the scale', () => {
  it('goes between frequencies, notes and levels and back', () => {
    expect(noteOf(440)).toBe(69);
    expect(hzOf(noteOf(123.4))).toBeCloseTo(123.4);
    expect(pitchText(40 - 0.14)).toBe('E2 −14 cents');
    expect(pitchText(60)).toBe('C4');
    expect(Math.abs(dbOfByte(byteOf(-31)) + 31)).toBeLessThan(0.3);
  });

  it('gets lighter all the way', () => {
    const light = Array.from({ length: 50 }, (_, i) => { const [r, g, b] = heat(i / 49); return 0.2126 * r + 0.7152 * g + 0.0722 * b; });
    expect(light.every((v, i) => !i || v > light[i - 1])).toBe(true);
  });

  it('leaves out rows beyond what the sample rate holds', () => {
    expect(new Rows(1024, 48000).count).toBe(ROWS);
    expect(new Rows(1024, 8000).count).toBeLessThan(ROWS);
  });
});

describe('the picture of a sound', () => {
  it('shows a tone at its pitch and level, whichever look it is seen with', () => {
    for (const hz of [55, 180, 250, 400, 1000, 2000, 3000, 9000]) {
      const p = spectrogram(sound(1, sine(hz)), RATE), at = dbOfByte(levelAt(p, 0.5, noteOf(hz)));
      expect(at).toBeGreaterThan(-8.5);
      expect(at).toBeLessThan(-5.5);
      expect(dbOfByte(levelAt(p, 0.5, noteOf(hz) + 12))).toBeLessThan(-60);
    }
  });

  it('tells bass notes a semitone or two apart, and shows when a high sound starts', () => {
    const p = spectrogram(sound(1.5, t => sine(110, 0.4)(t) + sine(130.8, 0.4)(t)), RATE), db = (n: number) => dbOfByte(levelAt(p, 0.5, n));
    expect(db(noteOf(120))).toBeLessThan(Math.min(db(noteOf(110)), db(noteOf(130.8))) - 10);
    const tick = spectrogram(sound(1, t => (t > 0.5 && t < 0.52 ? sine(8000)(t) : 0)), RATE);
    expect(dbOfByte(levelAt(tick, 0.51, noteOf(8000)))).toBeGreaterThan(-12);
    expect(dbOfByte(levelAt(tick, 0.47, noteOf(8000)))).toBeLessThan(-80);
  });

  it('misses nothing between columns of a long sound, and has few of them', () => {
    const p = spectrogram(sound(90, t => (t % 10 < 0.005 ? sine(5000)(t) : 0)), RATE), row = noteOf(5000);
    expect(p.columns).toBe(1200);
    for (let k = 1; k < 9; k++) expect(Math.max(...[-1, 0, 1].map(c => dbOfByte(levelAt(p, (k * 10) / 90 + (c + 0.5) / 1200, row))))).toBeGreaterThan(-25);
  });

  it('is of the mix, unless the channels undo each other', () => {
    const l = sound(0.1, sine(300)), r = l.map(v => -v);
    expect(oneChannel([l, r])).toBe(l);
    expect(oneChannel([l, l])[37]).toBeCloseTo(l[37]);
  });
});

describe('the note of a sound', () => {
  it('is right to a cent or two from the lowest bass to high tones', () => {
    for (const hz of [32.7, 55, 82, 220, 441, 1234, 3000]) {
      for (const wave of [sine(hz), saw(hz)]) {
        const p = pitchOf(sound(0.6, wave), RATE)!;
        expect(Math.abs(p.note - noteOf(hz)), `${hz}`).toBeLessThan(0.03);
        expect(p.sure).toBe(true);
      }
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
