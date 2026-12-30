// The sounds chosen for the drums of a KIT: what is kept of them, what they are called, and that they stay with the module wherever it goes.
import { describe, expect, it } from 'vitest';
import { compactPatch } from '../../src/core/compactPatch';
import { kitIn, sanitizeKit, soundName, withDrumPlaying, withDrumSound, withKit, withOwnSound } from '../../src/core/kitSounds';
import { applyPreset, checkPresetState, presetOf } from '../../src/core/modulePresets';
import { sanitize } from '../../src/core/patch';
import { makeSub, sampleIds } from '../../src/core/subpatch';
import { build } from '../../src/presetKit';

const kit = () => build([['kit', 'kit'], ['out', 'audio']], 'kit.l>out.l');
const CLAP = { 56: { drum: 39, tune: -3 } };

describe('the sounds of a kit', () => {
  it('keeps only what differs from the usual, and nothing broken', () => {
    expect(sanitizeKit({ 56: { drum: 39, tune: 0, decay: 99, pan: 'x' }, 36: { drum: 36 }, 38: { gain: 1 }, 40: null, 12: { tune: 2 }, 41: { drum: 200, tune: 2 } })).toEqual({ 56: { drum: 39, decay: 4 }, 41: { tune: 2 } });
    for (const bad of [undefined, null, 'x', [], {}, { 36: 4 }]) expect(sanitizeKit(bad)).toBeUndefined();
  });

  it('changes one drum at a time, and back', () => {
    const one = withDrumSound(undefined, 56, { drum: 39 }), two = withDrumSound(one, 56, { tune: -3 });
    expect(two).toEqual(CLAP);
    expect(withDrumSound(two, 56, { drum: 56 })).toEqual({ 56: { tune: -3 } });
    expect(withOwnSound({ ...two, 36: { gain: 0.5 } }, 56)).toEqual({ 36: { gain: 0.5 } });
    expect(withOwnSound(two, 56)).toBeUndefined();
  });

  it('calls a drum by what is heard', () => {
    expect([soundName(CLAP, 56), soundName(CLAP, 36), soundName(undefined, 56)]).toEqual(['Hand Clap', 'Bass Drum 1', 'Cowbell']);
  });

  it('plays a sample in place of a drum, or a drum in place of a sample, and keeps how', () => {
    const one = withDrumPlaying(CLAP, 56, { sample: 's1' });
    expect(one).toEqual({ 56: { sample: 's1', tune: -3 } });
    expect(sanitizeKit({ 56: { sample: 's1', drum: 39 }, 36: { sample: 4 } })).toEqual({ 56: { sample: 's1' } });
    expect([withDrumPlaying(one, 56, { drum: 39 }), withDrumPlaying(one, 56, {})]).toEqual([CLAP, { 56: { tune: -3 } }]);
    expect([soundName(one, 56, () => 'Door'), soundName(one, 56, () => undefined)]).toEqual(['Door', 'Cowbell']);
  });

  it('names its samples as used, also after it was shared', () => {
    const p = withKit(kit(), 'kit', () => ({ 56: { sample: 's1' }, 57: { sample: 's2' } }));
    expect(sampleIds(sanitize(JSON.parse(JSON.stringify(compactPatch(makeSub(p, ['kit'], 'DRUMS', 's1')))))!)).toEqual(['s1', 's2']);
  });

  it('stays with the module when it is saved, shared and made a preset', () => {
    const p = withKit(kit(), 'kit', () => CLAP), of = (x: typeof p | null) => x?.modules.find(m => m.type === 'kit')?.kit;
    expect(of(sanitize(JSON.parse(JSON.stringify(compactPatch(p)))))).toEqual(CLAP);
    const state = checkPresetState(JSON.parse(JSON.stringify(presetOf(p.modules[0]))))!;
    expect(of(applyPreset(kit(), 'kit', state))).toEqual(CLAP);
    expect(of(applyPreset(p, 'kit', presetOf(kit().modules[0])))).toBeUndefined();
    expect('kit' in withKit(p, 'kit', () => undefined).modules[0]).toBe(false);
  });

  it('is found inside a sub-patch, and not where there are two', () => {
    const p = withKit(kit(), 'kit', () => CLAP);
    expect(kitIn(makeSub(p, ['kit'], 'DRUMS', 's1'))?.sounds).toEqual(CLAP);
    expect(kitIn({ ...p, modules: [...p.modules, { ...p.modules[0], id: 'kit2' }] })).toBeUndefined();
  });
});
