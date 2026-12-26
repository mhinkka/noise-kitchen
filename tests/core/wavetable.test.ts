// Wavetables: preparing them, the ones of the app, and that a chosen one is kept wherever an instrument goes.
import { describe, expect, it } from 'vitest';
import { applyWaveOp } from '../../src/core/ai/waveOps';
import { Fields } from '../../src/core/ai/opFields';
import { applyPreset, checkPresetState, presetOf } from '../../src/core/modulePresets';
import { makeModule, sanitize } from '../../src/core/patch';
import { readShareHash, shareUrl } from '../../src/core/shareLink';
import { makeSub } from '../../src/core/subpatch';
import type { Patch } from '../../src/core/types';
import { builtinTable, preparedWave, sanitizeWave, waveKey, type Wave } from '../../src/core/wavetable';
import { partialsOf, prepareTable, waveAt, waveOf } from '../../src/core/wavetableBands';
import { BUILTIN_TABLES } from '../../src/core/wavetables/builtin';

const holding = (wave?: Wave): Patch => ({ modules: [{ ...makeModule('wave', 'w'), ...(wave ? { wave } : {}) }, makeModule('audio', 'out')], cables: [] });
const patch = (built?: string) => holding(built ? { built } : undefined);
/** Of every kind a frame can be. */
const OWN: Wave = { frames: [{ points: [[0, 1], [0.5, 1], [0.5, -0.25], [1, -1]] }, { tones: [1, 0, 0.5] }, { tones: [0.5, 0.25], phases: [0, 0.25] }], raw: true };

describe('preparing a wavetable', () => {
  it('finds the overtones of a wave and writes it again', () => {
    const wave = Float64Array.from({ length: 1024 }, (_, i) => Math.sin((2 * Math.PI * i) / 1024) + 0.3 * Math.cos((2 * Math.PI * 5 * i) / 1024));
    const p = partialsOf(wave), again = waveOf(p, 1024);
    expect(p.sin[1]).toBeCloseTo(1, 9);
    expect(p.cos[5]).toBeCloseTo(0.3, 9);
    expect(Math.max(...again.map((v, i) => Math.abs(v - wave[i])))).toBeLessThan(1e-9);
  });

  it('leaves out of each octave what does not fit there, and joins the ends of each wave', () => {
    const p = partialsOf(Float64Array.from({ length: 4096 }, (_, i) => i / 2048 - 1)), t = prepareTable('t', [p]);
    t.size.forEach((size, k) => {
      const wave = t.data.slice(t.at[k], t.at[k] + size), has = partialsOf(wave);
      expect(Math.abs(has.sin[t.partials[k]])).toBeGreaterThan(1e-4);
      if (t.partials[k] * 2 < size / 2) expect(Math.abs(has.sin[t.partials[k] + 1])).toBeLessThan(1e-6);
      expect([t.data[t.at[k] - 1], t.data[t.at[k] + size], t.data[t.at[k] + size + 1]]).toEqual([wave[size - 1], wave[0], wave[1]]);
    });
  });
});

describe('the wavetables of the app', () => {
  it('have names of their own, and frames that are all loud enough and none too loud', () => {
    expect(new Set(BUILTIN_TABLES.flatMap(t => [t.id, t.name.toLowerCase()])).size).toBeGreaterThanOrEqual(BUILTIN_TABLES.length);
    expect(new Set(BUILTIN_TABLES.map(t => t.id)).size).toBe(BUILTIN_TABLES.length);
    for (const { id } of BUILTIN_TABLES) {
      const t = preparedWave({ built: id });
      for (let f = 0; f < t.frames; f++) {
        const wave = waveAt(t, t.frames > 1 ? f / (t.frames - 1) : 0, 512), peak = Math.max(...wave.map(Math.abs)), rms = Math.sqrt(wave.reduce((s, v) => s + v * v, 0) / 512);
        expect(peak, `${id} ${f}`).toBeLessThan(1.01);
        expect(rms, `${id} ${f}`).toBeGreaterThan(0.1);
      }
    }
  });

  it('do not fade out half-way between two frames', () => {
    const rms = (w: Float32Array) => Math.sqrt(w.reduce((s, v) => s + v * v, 0) / w.length);
    for (const { id } of BUILTIN_TABLES) {
      const t = preparedWave({ built: id });
      for (let f = 0; f + 1 < t.frames; f++) {
        const at = (x: number) => rms(waveAt(t, (f + x) / (t.frames - 1), 512));
        expect(at(0.5) / Math.min(at(0), at(1)), `${id} ${f}`).toBeGreaterThan(0.6);
      }
    }
  });
});

describe('a chosen wavetable', () => {
  it.each([['of the app', { built: 'vowels' }], ['drawn', OWN]] as [string, Wave][])('is kept in files, links, module presets and sub-patches: %s', async (_, wave) => {
    const p = holding(wave), chosen = (x?: Patch | null) => x?.modules.find(m => m.type === 'wave')?.wave;
    expect(chosen(sanitize(JSON.parse(JSON.stringify(p))))).toEqual(wave);
    expect(chosen((await readShareHash(new URL(await shareUrl(p, 'x', 'http://x/')).hash))?.patch)).toEqual(wave);
    const kept = checkPresetState(JSON.parse(JSON.stringify(presetOf(p.modules[0]))))!;
    expect(chosen(applyPreset(patch(), 'w', kept))).toEqual(wave);
    expect(chosen(applyPreset(p, 'w', presetOf(patch().modules[0])))).toBeUndefined();
    expect(chosen(sanitize(makeSub(p, ['w'], 'Sub', 's'))!.modules.find(m => m.id === 's')!.sub!.patch)).toEqual(wave);
    expect(waveKey(chosen(sanitize(JSON.parse(JSON.stringify(p)))))).toBe(waveKey(wave));
  });

  it('is the first one where it is not known, or left out', () => {
    for (const bad of [undefined, null, 5, {}, { built: 'nobody' }, { built: 'classic' }, { frames: [] }, { frames: [{ points: ['x'] }, { tones: [] }, 3] }]) expect(sanitizeWave(bad)).toBeUndefined();
    expect(builtinTable({ built: 'nobody' }).id).toBe('classic');
    expect(waveKey(undefined)).toBe(waveKey({ built: 'classic' }));
  });

  it('is chosen by the assistant, by name or id', () => {
    const run = (p: Patch, module: string, table: string) => applyWaveOp(p, new Fields({ module, table }, 'setWavetable'));
    expect(run(patch(), 'w', 'opening SAW').patch.modules[0].wave).toEqual({ built: 'opening' });
    expect(() => run(patch(), 'w', 'nobody')).toThrow(/Vowels/);
    expect(() => run(patch(), 'out', 'Vowels')).toThrow(/for a WAVE/);
  });

  it('is made by the assistant of shapes and overtones, filled up between them', () => {
    const run = (more: object) => applyWaveOp(patch(), new Fields({ module: 'w', ...more }, 'setWavetable')).patch.modules[0].wave as { frames: object[]; raw?: true };
    const made = run({ frames: [{ shape: 'sine' }, { overtones: [1, 0.5, 0, 0.25] }, { shape: 'square' }], fill: 9 });
    expect(made.frames).toHaveLength(9);
    expect(made.frames[4]).toEqual({ tones: [1, 0.5, 0, 0.25] });
    expect(sanitizeWave(JSON.parse(JSON.stringify(made)))).toEqual(made);
    for (const bad of [{}, { table: 'fm', frames: [{ shape: 'sine' }] }, { frames: [] }, { frames: [{ shape: 'blob' }] }, { frames: [{ overtones: [2] }] }, { frames: [{ overtones: [0, 0] }] }, { frames: [{ shape: 'sine', loud: 1 }] }]) expect(() => run(bad)).toThrow();
  });
});
