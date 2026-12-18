// Patches shared by the tests, written in the preset wiring notation ("from.port>to.port ...").
import { build } from '../src/presetKit';
import type { Cable, Patch } from '../src/core/types';

/**
 * A classic mono voice: KEYS plays a VCO through a VCF and VCA into AUDIO, with an ADSR opening the
 * VCA and the filter. Module ids: keys, vco, vcf, env, vca, out.
 */
export function voicePatch(): Patch {
  return build(
    [['keys', 'keys'], ['vco', 'vco', { freq: -12 }], ['vcf', 'vcf', { cutoff: 800 }], ['env', 'adsr'], ['vca', 'vca'], ['out', 'audio']],
    `keys.voct>vco.voct keys.gate>env.gate vco.saw>vcf.in vcf.lpf>vca.in env.env>vca.cv env.env>vcf.cutoff
     vca.out>out.l vca.out>out.r`);
}

/** A cable written as "from.port>to.port", for comparing cables regardless of their ids and colours. */
export const wire = (c: Cable) => `${c.from.m}.${c.from.p}>${c.to.m}.${c.to.p}`;

/** A patch's cables as a sorted list of wires. */
export const wires = (p: Patch) => p.cables.map(wire).sort();

/** A patch's module ids in rack order. */
export const ids = (p: Patch) => p.modules.map(m => m.id);
