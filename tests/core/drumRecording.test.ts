// Recording an instrument for a drum of KIT: the note to begin with, what is kept of the sound, and that the same one is not kept twice.
import { describe, expect, it } from 'vitest';
import { firstNote, madeId, madeName, soundingPart } from '../../src/core/drumRecording';
import { sanitizeKit, withDrumPlaying } from '../../src/core/kitSounds';
import { build } from '../../src/presetKit';

const tone = () => build([['keys', 'keys'], ['vco', 'vco'], ['out', 'audio']], 'keys.pv>vco.voct vco.saw>out.l');

describe('an instrument made into a drum', () => {
  it('begins with C2 for drums, C4 for others, and the very drum of a kit', () => {
    const kit = build([['kit', 'kit'], ['out', 'audio']], 'kit.l>out.l');
    expect([firstNote(tone(), 'Drums & percussion', 56), firstNote(tone(), 'Leads', 56), firstNote(tone(), undefined, 56), firstNote(kit, 'Drums & percussion', 56)]).toEqual([36, 60, 60, 56]);
  });

  it('goes by the instrument and its note, and has an id that stands for how it sounds', () => {
    const p = tone(), id = madeId(p, 36, 0.25), turned = { ...p, modules: p.modules.map(m => ({ ...m, params: { ...m.params, fine: 5 } })) };
    expect(madeName('Deep kick', 36)).toBe('Deep kick C2');
    expect(id).toMatch(/^smp-made-\w+$/);
    expect(madeId({ ...p, name: 'Other', desc: 'x' }, 36, 0.25)).toBe(id);
    expect(new Set([id, madeId(p, 37, 0.25), madeId(p, 36, 0.5), madeId(turned, 36, 0.25)]).size).toBe(4);
  });

  it('leaves out the silence before and after, on both sides at once', () => {
    const l = new Float32Array(100), r = new Float32Array(100);
    l.set([0.5, 0.2], 10); r.set([-0.8, 1e-5], 40);
    expect(soundingPart([l, r])).toEqual({ from: 10, to: 41, peak: expect.closeTo(0.8) });
    expect(soundingPart([l.fill(0.5)])).toMatchObject({ from: 0, to: 100 });
    expect(soundingPart([new Float32Array(100).fill(1e-6)])).toBeNull();
  });

  it('is kept with the drum for making it again, and only while it plays', () => {
    const made = { name: 'Deep kick', pitch: 36, own: true as const }, kit = withDrumPlaying({ 56: { gain: 0.5 } }, 56, { sample: 'smp-made-1', made });
    expect(kit).toEqual({ 56: { sample: 'smp-made-1', made, gain: 0.5 } });
    expect(sanitizeKit(JSON.parse(JSON.stringify(kit)))).toEqual(kit);
    expect(withDrumPlaying(kit, 56, { sample: 's2' })).toEqual({ 56: { sample: 's2', gain: 0.5 } });
    expect(sanitizeKit({ 56: { made }, 57: { sample: 's', made: { name: 'x', pitch: 'C2' } } })).toEqual({ 57: { sample: 's' } });
  });
});
