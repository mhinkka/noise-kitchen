// Bypass: a bypassed effect passes its input straight through; anything else goes quiet.
import { describe, expect, it } from 'vitest';
import { bypassedSignal, enginePatch, passesThrough, playedPatch, setBypass } from '../../src/core/bypass';
import { makeSub } from '../../src/core/subpatch';
import type { Patch } from '../../src/core/types';
import { build } from '../../src/presetKit';
import { voicePatch, wires } from '../fixtures';

const off = (p: Patch, ...ids: string[]) => setBypass(p, ids, true);

describe('setBypass', () => {
  it('marks and unmarks modules, leaving the others as the same objects', () => {
    const p = voicePatch();
    const b = off(p, 'vcf');
    expect(b.modules.find(m => m.id === 'vcf')!.bypass).toBe(true);
    expect(b.modules.find(m => m.id === 'vco')).toBe(p.modules.find(m => m.id === 'vco'));
    const back = setBypass(b, ['vcf'], false);
    expect('bypass' in back.modules.find(m => m.id === 'vcf')!).toBe(false);
  });
});

describe('playedPatch', () => {
  it('returns the patch itself when nothing is bypassed', () => {
    const p = voicePatch();
    expect(playedPatch(p)).toBe(p);
  });

  it('joins the cable after a bypassed filter to what feeds it, and drops its other cables', () => {
    const w = wires(playedPatch(off(voicePatch(), 'vcf')));
    expect(w).toContain('vco.saw>vca.in');
    expect(w.some(x => x.includes('vcf'))).toBe(false);
  });

  it('follows a chain of bypassed effects to the first live source', () => {
    const w = wires(playedPatch(off(voicePatch(), 'vcf', 'vca')));
    expect(w).toContain('vco.saw>out.l');
    expect(w).toContain('vco.saw>out.r');
  });

  it('silences a bypassed module that is not an effect', () => {
    expect(passesThrough('adsr')).toBe(false);
    expect(passesThrough('vcf')).toBe(true);
    const w = wires(playedPatch(off(voicePatch(), 'env')));
    expect(w.some(x => x.startsWith('env.'))).toBe(false);
    expect(w).toContain('vca.out>out.l');
  });

  it('feeds a stereo effect\'s right output from its left input when the right input is unpatched', () => {
    const p = build([['vco', 'vco'], ['verb', 'plate'], ['out', 'audio']], 'vco.saw>verb.l verb.l>out.l verb.r>out.r');
    expect(wires(playedPatch(off(p, 'verb')))).toEqual(['vco.saw>out.l', 'vco.saw>out.r']);
  });

  it('gives derived cables stable ids built from the cables they replace', () => {
    const p = off(voicePatch(), 'vcf');
    const a = playedPatch(p).cables.find(c => c.to.m === 'vca' && c.to.p === 'in')!;
    const b = playedPatch(p).cables.find(c => c.to.m === 'vca' && c.to.p === 'in')!;
    expect(a.id).toBe(b.id);
    expect(a.id).toContain('>');
  });

  it('carries nothing round a loop of bypassed modules', () => {
    const p = build([['a', 'vcf'], ['b', 'vcf'], ['out', 'audio']], 'a.lpf>b.in b.lpf>a.in b.lpf>out.l');
    expect(playedPatch(off(p, 'a', 'b')).cables).toEqual([]);
  });
});

describe('bypassedSignal', () => {
  it('shows on a bypassed output what its matching input brings', () => {
    const p = off(voicePatch(), 'vcf');
    expect(bypassedSignal(p, 'vcf', 'lpf', true)).toEqual({ m: 'vco', p: 'saw' });
    expect(bypassedSignal(p, 'vcf', 'in', false)).toEqual({ m: 'vco', p: 'saw' });
    expect(bypassedSignal(p, 'vcf', 'hpf', true)).toBeNull();
    expect(bypassedSignal(p, 'vco', 'saw', true)).toBeNull(); // not bypassed
  });
});

describe('enginePatch', () => {
  it('flattens sub-patches, then applies bypass inside them', () => {
    const p = off(makeSub(voicePatch(), ['vcf', 'env', 'vca'], 'AMP', 'amp'), 'amp');
    const w = wires(enginePatch(p));
    expect(w.some(x => x.includes('amp/'))).toBe(false); // everything inside is bypassed
    expect(w).toContain('vco.saw>out.l'); // the VCF and VCA pass the oscillator through
  });
});
