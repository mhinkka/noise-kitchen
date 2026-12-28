// Wavetables from recordings and from files, and files of them.
import { describe, expect, it } from 'vitest';
import { applyWaveOp } from '../../src/core/ai/waveOps';
import { Fields } from '../../src/core/ai/opFields';
import { samplesOf } from '../../src/core/multi';
import { makeModule } from '../../src/core/patch';
import { readWav, writeFrames } from '../../src/core/wavFile';
import { asTones } from '../../src/core/waveFrame';
import { framesOfTable, preparedWave, sanitizeWave, waveKey } from '../../src/core/wavetable';
import { waveAt } from '../../src/core/wavetableBands';
import { framesFromSound, guessSize, tableFromSamples, wavetableFile } from '../../src/core/wavetableFrom';

const RATE = 44100;
/** A voice that bends a little, with vibrato, whose third overtone grows while its second fades. */
function voice(secs: number, hz: number): Float32Array {
  const x = new Float32Array(Math.round(secs * RATE));
  let turn = 0;
  for (let i = 0; i < x.length; i++) {
    const t = i / x.length;
    turn += (hz * (1 + 0.01 * Math.sin((2 * Math.PI * 5 * i) / RATE))) / RATE;
    x[i] = 0.4 * (Math.sin(2 * Math.PI * turn) + (1 - t) * Math.sin(4 * Math.PI * turn + 1) + t * Math.sin(6 * Math.PI * turn + 2));
  }
  return x;
}
const all = (x: Float32Array, count = 8) => framesFromSound({ x, rate: RATE, from: 0, to: Infinity, count });

describe('a wavetable from a recording', () => {
  it('takes the overtones of each place, low or high, all beginning together', () => {
    for (const hz of [90, 220, 660]) {
      const found = all(voice(0.6, hz))!, first = asTones(found.frames[0]).tones, last = asTones(found.frames[7]).tones;
      expect(found.frames).toHaveLength(8);
      expect(Math.abs(found.notes[0] - (69 + 12 * Math.log2(hz / 440)))).toBeLessThan(0.3);
      expect([first[1], first[2], last[1], last[2]].map(v => Math.round(v * 5) / 5)).toEqual([1, 0, 0, 1]);
      expect(Math.max(...first.slice(4))).toBeLessThan(0.03);
      expect(found.frames.every(f => !('phases' in f))).toBe(true);
    }
  });

  it('leaves out silence, and says when there is no note', () => {
    const quiet = new Float32Array(RATE * 1.5), noise = Float32Array.from({ length: RATE }, (_, i) => Math.sin(i * i * 12.9898) % 1);
    quiet.set(voice(0.5, 220), RATE / 2);
    expect(all(quiet, 4)!.notes.every(n => Math.abs(n - 57) < 0.4)).toBe(true);
    expect(all(noise)).toBeNull();
    expect(all(new Float32Array(RATE))).toBeNull();
    expect(all(new Float32Array(100))).toBeNull();
  });
});

describe('files of wavetables', () => {
  it('are written with the length of a frame, and read back as the same sound', () => {
    const t = preparedWave({ frames: [{ tones: [1] }, { points: [[0, 1], [0.5, 1], [0.5, -1], [1, -1]] }] }), wav = readWav(wavetableFile(t))!, size = guessSize(wav);
    expect(wav.frame).toBe(t.size[0]);
    expect(size).toEqual({ size: t.size[0], sure: true });
    const again = tableFromSamples('x', wav.channels[0], size.size), a = waveAt(t, 0.5, 64), b = waveAt(again, 0.5, 64), scale = Math.max(...b) / Math.max(...a);
    expect(again.frames).toBe(2);
    expect(Math.max(...a.map((v, i) => Math.abs(v * scale - b[i])))).toBeLessThan(0.01);
  });

  it('are guessed by their length where they say nothing, and frames of any length can be played', () => {
    const of = (n: number, frame?: number) => guessSize({ channels: [new Float32Array(n)], frame });
    expect([of(2048 * 64), of(512 * 3), of(600), of(100_003), of(4096, 1024)]).toEqual([{ size: 2048, sure: true }, { size: 512, sure: true }, { size: 600, sure: true }, { size: 2048, sure: false }, { size: 1024, sure: true }]);
    // A file of 512 that says nothing: 2048 would hold every wave four times
    expect(guessSize({ channels: [Float32Array.from({ length: 512 * 64 }, (_, i) => Math.sin((2 * Math.PI * i) / 512) + (i / 32768) * Math.sin((6 * Math.PI * i) / 512))] })).toEqual({ size: 512, sure: true });
    const odd = tableFromSamples('odd', Float32Array.from({ length: 1200 }, (_, i) => (i < 600 ? 0.5 : 0.25) * Math.sin((2 * Math.PI * i) / 600)), 600), [one, two] = framesOfTable(odd).map(f => asTones(f).tones);
    expect(odd.frames).toBe(2);
    expect(one[0]).toBeCloseTo(1, 2);
    expect(two[0]).toBeCloseTo(0.5, 2); // as loud beside each other as in the file
    expect(Math.max(...one.slice(1))).toBeLessThan(0.002);
    expect(readWav(writeFrames(new Float32Array(16), 16))!.frame).toBe(16);
  });

  it('are named in an instrument by their sample, which goes along with it', () => {
    const wave = sanitizeWave({ sample: 'smp-one', size: 512, more: 1 })!;
    expect(wave).toEqual({ sample: 'smp-one', size: 512 });
    expect([{ sample: 'smp-one' }, { sample: 'smp-one', size: 3 }, { sample: '../x', size: 512 }].map(sanitizeWave)).toEqual([undefined, undefined, undefined]);
    expect(samplesOf({ wave })).toEqual(['smp-one']);
    expect(waveKey(wave)).not.toBe(waveKey({ sample: 'smp-one', size: 256 }));
  });

  it('can be chosen by the assistant, and recordings once they were analysed', () => {
    const p = { modules: [makeModule('wave', 'w')], cables: [] }, world = { sample: (k: string) => (k === 'nothing' ? undefined : { id: `smp-${k}`, name: k }), waves: (id: string) => (id === 'smp-file' ? { sample: id, size: 256 } : id === 'smp-sung' ? { frames: [{ tones: [1] }] } : undefined) };
    const run = (sample: string) => applyWaveOp(p, new Fields({ module: 'w', sample }, 'setWavetable'), world);
    expect(run('file').patch.modules[0].wave).toEqual({ sample: 'smp-file', size: 256 });
    expect(run('sung').text).toMatch(/Made a wavetable of “sung”/);
    expect(() => run('new')).toThrow(/analyze_sound/);
    expect(() => run('nothing')).toThrow(/no sample/);
  });
});
