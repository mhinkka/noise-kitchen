// WAVE's sound: clean and in tune at every pitch, without jumps, and one table for all voices.
import { describe, expect, it } from 'vitest';
import { TableBank } from '../../src/audio/tableBank';
import { WaveDsp } from '../../src/audio/waveDsp';
import { Spectrum } from '../../src/core/analysis/fft';
import { WARPS, warpedWave } from '../../src/core/waveWarp';
import { noPartials, prepareTable, waveAt } from '../../src/core/wavetableBands';
import { preparedWave } from '../../src/core/wavetable';

const SR = 48000, BLOCK = 128;
const saw = noPartials(), sine = noPartials();
for (let n = 1; n < saw.sin.length; n++) saw.sin[n] = 0.6 / n;
sine.sin[1] = 1;
const SAW = prepareTable('test:saw', [saw]), TWO = prepareTable('test:two', [sine, saw]);

/** Plays for a number of samples. each: what to set before a block, with its volts on V/Oct for each sample. */
function play(d: WaveDsp, samples: number, volts: (i: number) => number = () => 0, each: (block: number) => void = () => {}) {
  const out = new Float32Array(Math.ceil(samples / BLOCK) * BLOCK);
  for (let at = 0; at < out.length; at += BLOCK) {
    each(at / BLOCK);
    d.process([Float32Array.from({ length: BLOCK }, (_, i) => volts(at + i))], out.subarray(at, at + BLOCK));
  }
  return out;
}
const make = (settings: object) => { const d = new WaveDsp(SR); Object.assign(d.p, settings); return d; };
const biggestStep = (x: Float32Array) => { let most = 0; for (let i = 1; i < x.length; i++) most = Math.max(most, Math.abs(x[i] - x[i - 1])); return most; };

describe('WaveDsp', () => {
  it('plays a saw from C1 to C8 with nothing audible that is not one of its overtones, at the right pitch', () => {
    // Low notes take a long look, as their overtones lie close together
    const [long, short] = [131072, 32768].map(size => ({ size, spectrum: new Spectrum(size), hzPer: SR / size }));
    for (let octave = -3; octave <= 4; octave++) {
      const { size, spectrum, hzPer } = octave < 0 ? long : short, amps = new Float32Array(spectrum.bins);
      for (const semi of [0, 5, 11]) {
        const hz = 261.6256 * 2 ** (octave + semi / 12), d = make({ hz: 261.6256, key: SAW.key, table: SAW });
        spectrum.amplitudes(play(d, size + 4800, () => octave + semi / 12), 4800, amps);
        const own = amps[Math.round(hz / hzPer)];
        let stray = 0, strongest = 0;
        for (let b = 1; b * hzPer < 18000; b++) {
          const off = Math.abs(b * hzPer - Math.max(1, Math.round((b * hzPer) / hz)) * hz) / hzPer;
          if (off > 24) stray = Math.max(stray, amps[b]);
          if (amps[b] > amps[strongest]) strongest = b;
        }
        expect(20 * Math.log10(stray / own), `${hz.toFixed(0)} Hz`).toBeLessThan(-70);
        // The pitch, read between the bins beside the strongest, through a Hann window
        const [a, b, c] = [amps[strongest - 1], amps[strongest], amps[strongest + 1]].map(Math.log), at = (strongest + (a - c) / (2 * (a - 2 * b + c))) * hzPer;
        expect(Math.abs(1200 * Math.log2(at / hz)), `${hz.toFixed(0)} Hz`).toBeLessThan(hz < 60 ? 3 : 1);
      }
    }
  });

  it('moves along the table, and glides over octaves, without a jump', () => {
    const plain = biggestStep(play(make({ key: TWO.key, table: TWO, pos: 0 }), SR / 4));
    // The sine alone is the smooth one: near it, any click would stand out
    const soft = noPartials();
    soft.sin[1] = 0.1;
    const fading = prepareTable('test:fading', [sine, soft]), d = make({ key: fading.key, table: fading, pos: 0 });
    play(d, 4800);
    expect(biggestStep(play(d, 4800, () => 0, b => { d.p.pos = b % 8 < 4 ? 1 : 0; }))).toBeLessThan(plain * 1.5);
    const g = make({ key: TWO.key, table: TWO, pos: 0 });
    expect(biggestStep(play(g, SR, i => -2 + (4 * i) / SR))).toBeLessThan(plain * 4.2);
  });

  it('goes over to another table softly', () => {
    const d = make({ key: TWO.key, table: TWO, pos: 0 }), quiet = prepareTable('test:none', [noPartials()]);
    const before = biggestStep(play(d, 4800));
    Object.assign(d.p, { key: quiet.key, table: quiet });
    const after = play(d, 4800);
    expect(biggestStep(after)).toBeLessThan(before * 1.5);
    expect(Math.max(...after.slice(1000))).toBe(0);
  });

  it('stays at one place while it is kept there', () => {
    const d = make({ key: TWO.key, table: TWO, pos: 0, only: 1 }), whole = make({ key: TWO.key, table: TWO, pos: 1 });
    expect(play(d, 2400)).toEqual(play(whole, 2400));
  });

  it('jumps between frames only as a round begins, where they are not blended', () => {
    const d = make({ hz: 100, key: TWO.key, table: TWO, pos: 0.4, smooth: 0 }), x = play(d, 4800);
    expect(Math.max(...x)).toBeCloseTo(5, 1); // the sine alone
    d.p.pos = 0.6;
    const y = play(d, 4800);
    expect(y.slice(960).some((v, i) => i > 0 && Math.abs(v - y[960 + i - 1]) > 1)).toBe(true); // the saw's edge
  });

  it('shares a table brought by another voice, and asks for one that nobody has brought', () => {
    const shared = prepareTable('test:shared', [sine]), key = 'test:asked', asks: object[] = [];
    const first = make({ key: shared.key, table: shared });
    expect(Math.max(...play(first, 1024))).toBeGreaterThan(4);
    expect(Math.max(...play(make({ key: shared.key }), 1024))).toBeGreaterThan(4);
    const alone = make({ key });
    alone.post = m => asks.push(m);
    expect(Math.max(...play(alone, 1024))).toBe(0);
    expect(asks).toEqual([{ need: key }]);
    alone.p.table = prepareTable(key, [sine]);
    expect(Math.max(...play(alone, 1024))).toBeGreaterThan(4);
  });

  it('stays within its volts with every table of the app', () => {
    const d = make({ key: 'built:drift', table: preparedWave({ built: 'drift' }) });
    expect(Math.max(...play(d, SR, () => 0, b => { d.p.pos = b / 375; }).map(Math.abs))).toBeLessThan(5.6);
  });
});

describe('warps, sync and unison', () => {
  const size = 32768, spectrum = new Spectrum(size), amps = new Float32Array(spectrum.bins), hzPer = SR / size;
  const heard = (settings: object, volts?: (i: number) => number) => play(make({ hz: 261.6256, key: SAW.key, table: SAW, ...settings }), size + 9600, volts).subarray(9600);
  /** The strongest tone that is no overtone of a note, in dB against its strongest overtone. */
  const stray = (x: Float32Array, hz: number) => {
    spectrum.amplitudes(x, 0, amps);
    let own = 0, other = 0;
    for (let b = Math.round(30 / hzPer); b * hzPer < 17000; b++) {
      const off = Math.abs(b * hzPer - Math.max(1, Math.round((b * hzPer) / hz)) * hz) / hzPer;
      if (off > 6) other = Math.max(other, amps[b]); else own = Math.max(own, amps[b]);
    }
    return 20 * Math.log10(other / own);
  };

  it('stay clean, low and high, however far they go', () => {
    for (const kind of [1, 2, 3, 4, 5]) for (const warp of [0.35, 1]) for (const octave of [0, 3]) {
      expect(stray(heard({ kind, warp }, () => octave), 261.6256 * 2 ** octave), `${WARPS[kind]} ${warp} at C${octave + 4}`).toBeLessThan(octave ? -30 : -44);
    }
  });

  it('look as the picture shows them', () => {
    for (const kind of [1, 2, 3, 4, 5]) {
      const hz = 46.875, warp = 0.5, x = heard({ hz, kind, warp, key: TWO.key, table: TWO, pos: 0 }), want = warpedWave(waveAt(TWO, 0, 2048), kind, warp), mean = want.reduce((a, v) => a + v) / want.length;
      // One round is 1024 numbers: it is compared where it fits best, as filters and a jump take a little of its edges
      let best = Infinity;
      for (let from = 0; from < 1024; from++) {
        let sum = 0;
        for (let i = 0; i < 1024; i += 8) sum += (x[from + i] / 5 - (want[2 * i] - mean)) ** 2;
        best = Math.min(best, Math.sqrt(sum / 128));
      }
      expect(best, WARPS[kind]).toBeLessThan(0.1);
    }
  });

  it('come and go without a click, and change nothing at 0%', () => {
    const d = make({ hz: 110, key: TWO.key, table: TWO, pos: 0 }), plain = biggestStep(play(d, SR / 4));
    expect(play(make({ hz: 110, key: TWO.key, table: TWO, kind: 4, warp: 0 }), 4800)).toEqual(play(make({ hz: 110, key: TWO.key, table: TWO }), 4800));
    d.p.kind = 3;
    expect(biggestStep(play(d, SR / 2, () => 0, b => { d.p.warp = b < 90 ? b / 90 : 0; }))).toBeLessThan(plain * 5);
    Object.assign(d.p, { kind: 1, warp: 0.2 });
    expect(biggestStep(play(d, SR / 4))).toBeLessThan(plain * 5);
  });

  it('follow another oscillator at Sync', () => {
    const d = make({ hz: 300, key: SAW.key, table: SAW, sync: 1 }), other = 187.5, out = new Float32Array(size + 9600 + 128);
    for (let at = 0; at + BLOCK <= out.length; at += BLOCK) {
      const s = Float32Array.from({ length: BLOCK }, (_, i) => 5 * Math.sin((2 * Math.PI * other * (at + i)) / SR + 0.1)), none = new Float32Array(BLOCK);
      d.process([none, none, none, none, s], out.subarray(at, at + BLOCK));
    }
    expect(stray(out.subarray(9600), other)).toBeLessThan(-44); // it has the other's pitch
  });

  it('spread the copies of unison over both outputs, no louder than one', () => {
    const rms = (x: Float32Array) => Math.sqrt(x.reduce((a, v) => a + v * v, 0) / x.length), one = rms(heard({}));
    for (const uni of [2, 3, 4, 5]) {
      const d = make({ hz: 261.6256, key: SAW.key, table: SAW, uni, det: 0.5 }), l = new Float32Array(SR * 2), r = new Float32Array(SR * 2);
      for (let at = 0; at + BLOCK <= l.length; at += BLOCK) d.process([], l.subarray(at, at + BLOCK), r.subarray(at, at + BLOCK));
      const both = l.reduce((a, v, i) => a + v * r[i], 0) / l.length / rms(l) / rms(r);
      expect(rms(l) / one).toBeGreaterThan(0.7);
      expect(rms(l) / one).toBeLessThan(1.3);
      expect(rms(r) / rms(l)).toBeGreaterThan(0.75);
      expect(rms(r) / rms(l)).toBeLessThan(1.33);
      expect(both).toBeLessThan(0.75);
    }
    const d = make({ hz: 261.6256, key: SAW.key, table: SAW }), l = new Float32Array(BLOCK), r = new Float32Array(BLOCK);
    d.process([], l, r);
    expect(r).toEqual(l);
  });
});

describe('TableBank', () => {
  it('sends a table once to each context, and again only when asked, but not to all who ask at once', () => {
    let now = 0;
    const bank = new TableBank(() => now), a = {}, b = {};
    expect([bank.isFirst(a, 'x'), bank.isFirst(a, 'x'), bank.isFirst(b, 'x')]).toEqual([true, false, true]);
    now = 1000;
    expect([bank.mustSend(a, 'x'), bank.mustSend(a, 'x')]).toEqual([true, false]);
    now = 1100;
    expect(bank.mustSend(a, 'x')).toBe(true);
  });
});
