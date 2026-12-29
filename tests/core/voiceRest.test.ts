// Which voices may stop computing while nobody can hear them.
import { describe, expect, it } from 'vitest';
import { polyLayout } from '../../src/core/poly';
import type { Patch } from '../../src/core/types';
import { restGroups } from '../../src/core/voiceRest';
import { build } from '../../src/presetKit';

/** The voices that rest in a patch while the given voices of its envelopes (id:voice) sound. */
function resting(p: Patch, ...sounding: string[]) {
  const idle = (m: string, voice: number) => m.startsWith('env') && !sounding.includes(`${m}:${voice}`);
  return [...restGroups(p, polyLayout(p)).values()].flatMap(g => [...g.resting(idle)].map(v => `${v.m}:${v.voice}`)).sort();
}
const MODS: Parameters<typeof build>[0] = [['keys', 'keys'], ['vco', 'vco'], ['vcf', 'vcf'], ['env', 'adsr'], ['vca', 'vca'], ['out', 'audio'], ['scope', 'scope'], ['lfo', 'lfo']];
const WIRES = 'keys.pv>vco.voct vco.saw>vcf.in vcf.lpf>vca.in keys.pg>env.gate env.env>vca.cv env.env>vcf.cutoff vca.out>out.l';
const voices = (...v: number[]) => ['vcf', 'vco'].flatMap(m => v.map(i => `${m}:${i}`));

describe('restGroups', () => {
  it('rests what leads only to a VCA its envelope holds shut, voice by voice', () => {
    expect(resting(build(MODS, WIRES))).toEqual(voices(0, 1, 2, 3));
    expect(resting(build(MODS, WIRES), 'env:1')).toEqual(voices(0, 2, 3));
  });

  it('keeps awake what is also seen or heard somewhere else', () => {
    expect(resting(build(MODS, WIRES + ' vco.sin>scope.ch1'))).toEqual(['vcf:0', 'vcf:1', 'vcf:2', 'vcf:3']);
    expect(resting(build(MODS, WIRES + ' vcf.hpf>out.r'))).toEqual([]);
  });

  it('keeps a VCA open that something besides envelopes opens, or nothing at all', () => {
    expect(resting(build(MODS, WIRES + ' lfo.sin>vca.cv'))).toEqual([]);
    expect(resting(build(MODS, WIRES.replace('env.env>vca.cv', '')))).toEqual([]);
  });

  it('follows one envelope for every voice, and every envelope for one VCA', () => {
    const one = WIRES.replace('keys.pg>', 'keys.gate>');
    expect(resting(build(MODS, one))).toEqual(voices(0, 1, 2, 3));
    expect(resting(build(MODS, one), 'env:0')).toEqual([]);
    const summed = 'keys.pv>vco.voct keys.pg>env.gate vco.saw>vcf.in vcf.lpf>out.l';
    expect(resting(build(MODS, summed))).toEqual([]);
  });

  it('leaves a loop running, and racks without thick cables', () => {
    expect(resting(build(MODS, WIRES.replace('vcf.lpf>vca.in', 'vcf.lpf>vco.fm')))).toEqual([]);
    expect(resting(build(MODS, WIRES.replace('keys.pv', 'keys.voct').replace('keys.pg', 'keys.gate')))).toEqual([]);
  });

  it('rests, voice by voice, what leads to a channel of MIX-8 that envelopes open', () => {
    const p = (wires: string) => build([...MODS, ['mix', 'mix8']], `keys.pv>vco.voct vco.saw>vcf.in keys.pg>env.gate vcf.lpf>mix.l1 mix.outl>out.l ${wires}`);
    expect(resting(p('env.env>mix.lc1'), 'env:1')).toEqual(voices(0, 2, 3));
    expect(resting(p('env.env>mix.lc2'))).toEqual([]);
    expect(resting(p(''))).toEqual([]);
  });
});
