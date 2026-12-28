// Spectra and the picture of a sound, on sounds whose frequencies are known.
import { describe, expect, it } from 'vitest';
import { Spectrum } from '../../../src/core/analysis/fft';
import { byteOf, dbOfByte, heat, hzOf, noteOf, pitchText, Rows, ROWS } from '../../../src/core/analysis/scale';
import { levelAt, oneChannel, spectrogram } from '../../../src/core/analysis/spectrogram';
import { noise, RATE, sine, sound } from './sounds';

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
    // In the middle of each look, and where one goes over into the next, at 250 and 2000 Hz
    for (const hz of [55, 250, 700, 2000, 9000]) {
      const p = spectrogram(sound(0.4, sine(hz)), RATE), at = dbOfByte(levelAt(p, 0.5, noteOf(hz)));
      expect(at).toBeGreaterThan(-8.5);
      expect(at).toBeLessThan(-5.5);
      expect(dbOfByte(levelAt(p, 0.5, noteOf(hz) + 12))).toBeLessThan(-60);
    }
  });

  it('tells bass notes a semitone or two apart, and shows when a high sound starts', () => {
    const p = spectrogram(sound(0.5, t => sine(110, 0.4)(t) + sine(130.8, 0.4)(t)), RATE), db = (n: number) => dbOfByte(levelAt(p, 0.5, n));
    expect(db(noteOf(120))).toBeLessThan(Math.min(db(noteOf(110)), db(noteOf(130.8))) - 10);
    const tick = spectrogram(sound(0.4, t => (t > 0.2 && t < 0.22 ? sine(8000)(t) : 0)), RATE);
    expect(dbOfByte(levelAt(tick, 0.21 / 0.4, noteOf(8000)))).toBeGreaterThan(-12);
    expect(dbOfByte(levelAt(tick, 0.17 / 0.4, noteOf(8000)))).toBeLessThan(-80);
  });

  it('misses nothing between columns of a long sound, and has few of them', () => {
    // A minute, at a low rate to be quick: columns are 50 ms apart, and a look for high tones is 21 ms long
    const rate = 12000, p = spectrogram(sound(60, t => (t % 7 < 0.005 ? sine(5000)(t) : 0), rate), rate), row = noteOf(5000);
    expect(p.columns).toBe(1200);
    for (let k = 1; k < 8; k++) expect(Math.max(...[-1, 0, 1].map(c => dbOfByte(levelAt(p, (k * 7) / 60 + (c + 0.5) / 1200, row))))).toBeGreaterThan(-25);
  });

  it('is of the mix, unless the channels undo each other', () => {
    const l = sound(0.1, sine(300)), r = l.map(v => -v);
    expect(oneChannel([l, r])).toBe(l);
    expect(oneChannel([l, l])[37]).toBeCloseTo(l[37]);
  });
});
