// Polyphonic cables: how many voices each module runs and each cable carries.
import { describe, expect, it } from 'vitest';
import { MAX_VOICES, polyLayout, wideJacks } from '../../src/core/poly';
import { MANY_VOICES, POLY_VOICES } from '../../src/core/voiceCount';
import { build } from '../../src/presetKit';
import { voicePatch } from '../fixtures';

describe('wideJacks', () => {
  it('are the ends of cables with several channels, and outputs that always have them', () => {
    const p = build([['keys', 'keys'], ['vco', 'vco'], ['lfo', 'lfo'], ['out', 'audio']], `keys.pv>vco.voct vco.saw>out.l`), wide = wideJacks(p, polyLayout(p));
    expect(wide.get('keys')).toMatch(/ pv:o .*pg:o /);
    expect(wide.get('keys')).not.toContain(' voct');
    expect(wide.get('vco')).toMatch(/ saw:o .*voct:i /);
    expect(wide.get('out')).toBe(' l:i ');
    expect(wide.has('lfo')).toBe(false);
    expect(wideJacks(voicePatch(), polyLayout(voicePatch())).get('vco')).toBeUndefined();
  });
});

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

  it('carries eight voices once the keyboard is set to, and MACRO and SAMPLER play them', () => {
    for (const from of ['keys', 'trackin'] as const) {
      const at = (v8: number) => polyLayout(build([['k', from, { v8 }], ['m', 'macro'], ['s', 'sampler'], ['vel', 'vca'], ['out', 'audio']],
        'k.pv>m.voct k.pg>m.trig k.pv>s.voct k.pg>s.gate m.out>vel.in s.out>vel.in k.pvel>vel.cv vel.out>out.l'));
      for (const id of ['m', 's', 'vel']) expect([at(0).voices(id), at(1).voices(id)], id).toEqual([POLY_VOICES, MANY_VOICES]);
      expect(at(1).outChannels('k', 'pvel')).toBe(MANY_VOICES);
      expect(at(1).outChannels('k', 'voct')).toBe(1);
    }
  });

  it('lets MIX add the voices up, or keep them apart in Poly', () => {
    const at = (poly?: number) => polyLayout(build([['k', 'keys'], ['vco', 'vco'], ['noise', 'noise'], ['mix', 'mix', poly === undefined ? {} : { poly }], ['vcf', 'vcf'], ['out', 'audio']],
      'k.pv>vco.voct vco.saw>mix.i1 noise.pink>mix.i2 mix.out>vcf.in vcf.lpf>out.l'));
    for (const l of [at(), at(0)]) expect([l.inChannels('mix', 'i1'), l.outChannels('mix', 'out'), l.voices('vcf')]).toEqual([1, 1, 1]);
    const l = at(1);
    expect([l.inChannels('mix', 'i1'), l.inChannels('mix', 'i2'), l.outChannels('mix', 'out'), l.voices('vcf')]).toEqual(Array(4).fill(POLY_VOICES));
    // With thin cables only, Poly changes nothing
    expect(polyLayout(build([['vco', 'vco'], ['mix', 'mix', { poly: 1 }]], 'vco.saw>mix.i1')).voices('mix')).toBe(1);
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

describe('a channel of MIX-8', () => {
  const of = (wires: string) => {
    const l = polyLayout(build([['k', 'keys'], ['v', 'vco'], ['e', 'adsr'], ['m', 'mix8'], ['o', 'audio']], `k.pv>v.voct k.pg>e.gate v.saw>m.l1 v.sin>m.l2 m.outl>o.l ${wires}`));
    return [l.voices('m'), l.inChannels('m', 'l1'), l.inChannels('m', 'lc1'), l.inChannels('m', 'l2'), l.outChannels('m', 'outl')];
  };
  it('takes the notes apart for a thick level or pan, and only there', () => {
    expect(of('')).toEqual([1, 1, 1, 1, 1]);
    expect(of('e.env>m.lc1')).toEqual([1, 4, 4, 1, 1]);
    expect(of('e.env>m.pc2')).toEqual([1, 1, 1, 4, 1]);
  });
});

describe('voices spread', () => {
  it('to the end of a long chain, in whatever order its cables were plugged', () => {
    const ids = Array.from({ length: 14 }, (_, i) => `f${i}`);
    const wires = ['k.pv>f0.in', ...ids.slice(1).map((id, i) => `${ids[i]}.lpf>${id}.in`)].reverse().join(' ');
    expect(polyLayout(build([['k', 'keys'], ...ids.map(id => [id, 'vcf'] as [string, 'vcf'])], wires)).voices('f13')).toBe(4);
  });

  it('into a channel of MIX-8 as wide as its widest cable, so that no note of eight is lost beside a place for only four', () => {
    const l = polyLayout(build([['k', 'keys', { v8: 1 }], ['q', 'keys'], ['v', 'vco'], ['e', 'adsr'], ['m', 'mix8']], 'k.pv>v.voct q.pg>e.gate v.saw>m.l1 e.env>m.pc1'));
    expect(['l1', 'r1', 'lc1', 'pc1', 'l2'].map(p => l.inChannels('m', p))).toEqual([8, 8, 8, 8, 1]);
  });
});
