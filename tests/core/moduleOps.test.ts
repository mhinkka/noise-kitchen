// Knob and MIDI-map edits on modules: reset, randomize, and MIDI learn bookkeeping.
import { describe, expect, it } from 'vitest';
import { assignMidi, clearMidiCc, removeMidi, setKnobs } from '../../src/core/moduleOps';
import { getDef } from '../../src/modules';
import type { Patch } from '../../src/core/types';
import { build } from '../../src/presetKit';

const patch = () => build([['f', 'vcf', { cutoff: 5000, res: 0.9 }], ['l', 'lfo', { ofst: 1 }], ['out', 'audio', { vol: 0.2 }]], 'f.lpf>out.l');
const params = (p: Patch, id: string) => p.modules.find(m => m.id === id)!.params;

describe('setKnobs', () => {
  it('resets every knob and switch of the chosen modules to its default', () => {
    const p = setKnobs(patch(), ['f', 'l'], false);
    for (const d of getDef('vcf').params) expect(params(p, 'f')[d.id]).toBe(d.def);
    expect(params(p, 'l').ofst).toBe(0);
    expect(params(p, 'out').vol).toBe(0.2); // not chosen
  });

  it('randomizes knobs within range but leaves switches and protected knobs such as volume alone', () => {
    let i = 0;
    const rnd = () => [0, 1, 0.5][i++ % 3];
    const p = setKnobs(patch(), ['f', 'l', 'out'], true, rnd);
    for (const d of getDef('vcf').params) {
      expect(params(p, 'f')[d.id]).toBeGreaterThanOrEqual(d.min);
      expect(params(p, 'f')[d.id]).toBeLessThanOrEqual(d.max);
    }
    expect(params(p, 'f').cutoff).toBe(20); // the first random draw, 0, is the bottom of the range
    expect(params(p, 'l').ofst).toBe(1);
    expect(params(p, 'out').vol).toBe(0.2);
  });

  it('leaves the original patch untouched', () => {
    const p = patch(), before = JSON.stringify(p);
    setKnobs(p, ['f'], true);
    expect(JSON.stringify(p)).toBe(before);
  });
});

describe('MIDI mappings', () => {
  const CC74 = { cc: 74, ch: 1 }, CC71 = { cc: 71, ch: 1 };

  it('maps a controller to a knob', () => {
    expect(assignMidi(patch(), 'f', 'cutoff', CC74).modules[0].midi).toEqual({ cutoff: CC74 });
  });

  it('moves a controller already playing another knob, so one controller plays one knob', () => {
    const p = assignMidi(assignMidi(patch(), 'f', 'cutoff', CC74), 'l', 'rate', CC74);
    expect(p.modules.find(m => m.id === 'f')!.midi).toBeUndefined();
    expect(p.modules.find(m => m.id === 'l')!.midi).toEqual({ rate: CC74 });
  });

  it('replaces the controller a knob had before, and tells channels apart', () => {
    let p = assignMidi(patch(), 'f', 'cutoff', CC74);
    p = assignMidi(p, 'f', 'cutoff', CC71);
    p = assignMidi(p, 'f', 'res', { cc: 71, ch: 2 });
    expect(p.modules[0].midi).toEqual({ cutoff: CC71, res: { cc: 71, ch: 2 } });
  });

  it('clears a controller everywhere, or one knob\'s mapping', () => {
    let p = assignMidi(assignMidi(patch(), 'f', 'cutoff', CC74), 'f', 'res', CC71);
    expect(clearMidiCc(p, CC74).modules[0].midi).toEqual({ res: CC71 });
    p = removeMidi(p, 'f', 'res');
    expect(p.modules[0].midi).toEqual({ cutoff: CC74 });
    expect(removeMidi(p, 'f', 'cutoff').modules[0].midi).toBeUndefined();
  });

  it('returns modules it does not change as the same objects', () => {
    const p = patch();
    const q = clearMidiCc(p, CC74);
    expect(q.modules.every((m, i) => m === p.modules[i])).toBe(true);
  });
});
