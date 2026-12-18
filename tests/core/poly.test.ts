// Polyphonic cables: how many voices each module runs and each cable carries.
import { describe, expect, it } from 'vitest';
import { MAX_VOICES, polyLayout } from '../../src/core/poly';
import { POLY_VOICES } from '../../src/modules/keys';
import { build } from '../../src/presetKit';
import { voicePatch } from '../fixtures';

describe('polyLayout', () => {
  it('runs every module with one voice in a mono patch', () => {
    const l = polyLayout(voicePatch());
    for (const id of ['vco', 'vcf', 'env', 'vca', 'out']) expect(l.voices(id)).toBe(1);
    expect(l.outChannels('vca', 'out')).toBe(1);
  });

  it('spreads voices from a poly output along poly modules', () => {
    const p = build([['keys', 'keys'], ['vco', 'vco'], ['vcf', 'vcf'], ['env', 'adsr'], ['vca', 'vca'], ['out', 'audio']],
      `keys.pv>vco.voct keys.pg>env.gate vco.saw>vcf.in vcf.lpf>vca.in env.env>vca.cv vca.out>out.l`);
    const l = polyLayout(p);
    for (const id of ['vco', 'vcf', 'env', 'vca']) expect(l.voices(id), id).toBe(POLY_VOICES);
    expect(l.outChannels('keys', 'pv')).toBe(POLY_VOICES);
    expect(l.outChannels('vca', 'out')).toBe(POLY_VOICES);
    expect(l.inChannels('vca', 'in')).toBe(POLY_VOICES);
    // AUDIO is not poly: it hears the sum of the voices on one channel
    expect(l.voices('out')).toBe(1);
    expect(l.inChannels('out', 'l')).toBe(1);
  });

  it('settles on feedback loops without exceeding the voice limit', () => {
    const p = build([['keys', 'keys'], ['a', 'vcf'], ['b', 'vcf']], 'keys.pv>a.cutoff a.lpf>b.in b.lpf>a.in');
    const l = polyLayout(p);
    expect(l.voices('a')).toBe(POLY_VOICES);
    expect(l.voices('b')).toBeLessThanOrEqual(MAX_VOICES);
  });

  it('answers 1 for modules it does not know', () => {
    expect(polyLayout(voicePatch()).outChannels('ghost', 'out')).toBe(1);
  });
});
