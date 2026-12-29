// Building blocks for writing presets: a compact wiring notation, a mono synth voice, scales for
// QUANT, and wrapping modules into sub-patches as Ctrl+G does.
import { buildPatch, makeModule, sanitize, uid } from './core/patch';
import { editSub, makeSub, type SubPort } from './core/subpatch';
import { captureScene, morphScenes } from './core/scenes';
import type { Scene } from './core/sceneData';
import type { Multi } from './core/multi';
import type { Wave } from './core/wavetable';
import type { Cable, ModType, Patch } from './core/types';

/** A module in a preset: id, type, knob settings, and for a SAMPLER its sample, for a MULTI what it plays, for a WAVE its wavetable, or for a NOTE its text. */
export type M = [id: string, type: ModType, params?: Record<string, number>, own?: string | Multi | Wave];

/** The cables of a wiring list such as "keys.gate>env.gate vco.saw>vcf.in", as buildPatch takes them, coloured in turn. */
export const readWires = (wires: string) => wires.trim().split(/\s+/).map((w, i): [string, string, string, string, number] => {
  const [a, b] = w.split('>');
  const [fm, fp] = a.split('.'), [tm, tp] = b.split('.');
  return [fm, fp, tm, tp, i];
});

/** Builds a patch from module specs and a wiring list such as "keys.gate>env.gate vco.saw>vcf.in". */
export function build(mods: M[], wires: string): Patch {
  const kept = (t: ModType, own: string | Multi | Wave) => (typeof own !== 'string' ? ('zones' in own ? { multi: own } : { wave: own }) : t === 'note' ? { text: own } : { sample: own });
  const modules = mods.map(([id, t, p, own]) => ({ ...makeModule(t, id, p), ...(own ? kept(t, own) : {}) }));
  const { cables } = buildPatch(modules, readWires(wires));
  const p = sanitize({ modules, cables })!;
  if (p.cables.length !== cables.length) console.warn('Preset has invalid cables:', wires);
  return p;
}

/** A knob to show on a sub-patch: [inner module, parameter, label]. A knob of a sub-patch inside is [subId, 'k1', label]. */
export type KnobSpec = [m: string, p: string, label: string];

/**
 * Wraps modules ids of p into sub-patch id, as Ctrl+G does, then names it, relabels its jacks and
 * shows the given knobs on its panel. labels maps a jack's default label, or "@" and its id (such as
 * "@i2", for jacks whose labels repeat), to a new label.
 */
export function wrap(p: Patch, ids: string[], id: string, name: string, knobs: KnobSpec[], labels: Record<string, string> = {}): Patch {
  const made = makeSub(p, ids, name, id);
  const s = made.modules.find(m => m.id === id)!.sub!;
  const relabel = (xs: SubPort[]) => xs.map(x => ({ ...x, label: labels['@' + x.id] ?? labels[x.label] ?? x.label }));
  return editSub(made, id, {
    name, ins: relabel(s.ins), outs: relabel(s.outs),
    knobs: knobs.map(([m, p, label], i) => ({ id: `k${i + 1}`, m, p, label })),
  });
}

/** A mono synth voice to wrap: VCO wave into VCF and VCA, both opened by one ADSR. Module ids start with pre. */
export function voice(pre: string, wave: string, vco: Record<string, number>, vcf: Record<string, number>, env: Record<string, number>, level: number) {
  return {
    mods: [[`${pre}vco`, 'vco', vco], [`${pre}vcf`, 'vcf', vcf], [`${pre}env`, 'adsr', env], [`${pre}vca`, 'vca', { level }]] as M[],
    wires: `${pre}vco.${wave}>${pre}vcf.in ${pre}vcf.lpf>${pre}vca.in ${pre}env.env>${pre}vca.cv ${pre}env.env>${pre}vcf.cutoff`,
    ids: [`${pre}vco`, `${pre}vcf`, `${pre}env`, `${pre}vca`],
  };
}

/** The knobs a wrapped voice shows: Cutoff, Res, Decay and Level. */
export const voiceKnobs = (pre: string): KnobSpec[] =>
  [[`${pre}vcf`, 'cutoff', 'Cutoff'], [`${pre}vcf`, 'res', 'Res'], [`${pre}env`, 'd', 'Decay'], [`${pre}vca`, 'level', 'Level']];

/** QUANT settings for C minor pentatonic: C E♭ F G B♭. */
export const C_MINOR_PENTA = { n1: 0, n2: 0, n4: 0, n6: 0, n8: 0, n9: 0, n11: 0 };
/** QUANT settings for A natural minor: A B C D E F G. */
export const A_MINOR = { n1: 0, n3: 0, n6: 0, n8: 0, n10: 0 };

/** A SEQ-3x8 knob value for a pitch in semitones above C, in its default 0–2 V range. */
export const semi = (n: number) => n / 24;

/** A patch with some knobs changed: changes holds new values by module id, then knob id. */
export function withChanges(p: Patch, changes: Scene): Patch {
  return { ...p, modules: p.modules.map(m => (changes[m.id] ? { ...m, params: { ...m.params, ...changes[m.id] } } : m)) };
}

/**
 * An instrument with more modules, and with cables written as in build. A new cable takes the place of one that went into the same jack.
 * before: the module they stand in front of in the rack; at the end unless given.
 */
export function extended(p: Patch, mods: readonly M[], wires: string, before?: string): Patch {
  const { modules, cables } = buildPatch(mods.map(([id, type, params]) => makeModule(type, id, params)), readWires(wires));
  const taken = (c: Cable) => cables.some(x => x.to.m === c.to.m && x.to.p === c.to.p), at = p.modules.findIndex(m => m.id === before);
  const place = at < 0 ? p.modules.length : at;
  return {
    ...p, modules: [...p.modules.slice(0, place), ...modules, ...p.modules.slice(place)],
    cables: [...p.cables.filter(c => !taken(c)), ...cables.map(c => ({ ...c, id: uid('c') }))],
  };
}

/**
 * Stores scenes in SCENES module mid of p, one per entry of scenes, each written as the knob changes it
 * makes to p (so a scene only lists what differs). The patch then plays scene 1, with B set to scene 2.
 */
export function withScenes(p: Patch, mid: string, scenes: Scene[]): Patch {
  const slots = scenes.map(changes => captureScene(withChanges(p, changes)));
  const set = { ...p, modules: p.modules.map(m => (m.id === mid ? { ...m, scenes: slots, params: { ...m.params, a: 1, b: Math.min(2, slots.length), morph: 0 } } : m)) };
  return morphScenes(set, mid);
}
