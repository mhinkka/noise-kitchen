// Making modules of a library out of SCRIPT modules: from the code editor's Make it a module, and from scripts saved as presets, which can be put into a
// library file. Pure rules.
import { LIMITS, type LibraryModule } from './moduleLibraryFile';
import type { ModulePreset } from './modulePresets';
import { STARTER_SCRIPT } from './scriptCode';

/** What the module made needs to know about the SCRIPT. */
export interface ScriptJacks {
  /** How many of In 1–4 and Out 1–4 the module keeps, so the code's ins[i] and outs[i] still match. */
  inputs: number;
  outputs: number;
  /** SCRIPT's knob values now, to become the new module's defaults. */
  knobs: Record<string, number>;
}
/** The jacks a SCRIPT has of either kind. */
const JACKS = 4;

/** The module entry made from a script: knobs A–D as 0–1 percentages, and the jacks kept. */
export function moduleFromScript(code: string, name: string, full: string, jacks: ScriptJacks): LibraryModule {
  const id = name.toLowerCase().replace(/[^a-z0-9]/g, '').replace(/^[0-9]+/, '').slice(0, 16) || 'script';
  const ports = (n: number, prefix: 'in' | 'out', label: string) =>
    Array.from({ length: n }, (_, i) => ({ id: `${prefix}${i + 1}`, label: `${label} ${i + 1}`, kind: 'audio' as const }));
  return {
    id, name: name.toUpperCase().slice(0, LIMITS.name), full: full || name,
    params: ['a', 'b', 'c', 'd'].map(k => ({ id: k, label: k.toUpperCase(), min: 0, max: 1, def: jacks.knobs[k] ?? 0.5, unit: '%' as const })),
    inputs: ports(jacks.inputs, 'in', 'In'), outputs: ports(Math.max(1, jacks.outputs), 'out', 'Out'),
    doc: { purpose: full || 'A module made from a SCRIPT.', about: full || 'Made from a SCRIPT module.', params: {}, inputs: {}, outputs: {}, usage: [] },
    code,
  };
}

/** How many jacks some code uses: up to the highest number it names, as in outs[1]; all of them where it goes about it in another way, such as in a loop. */
export function jacksUsed(code: string): { inputs: number; outputs: number } {
  const plain = code.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, ''), heads = /\bprocess\s*\(([^)]*)\)/.exec(plain);
  const body = heads ? plain.replace(heads[0], '') : plain;
  const upTo = (name: string) => {
    const all = body.match(new RegExp(`\\b${name}\\b(\\s*\\[\\s*\\d+\\s*\\])?`, 'g')) ?? [];
    return heads?.[1].includes(name) === false || all.some(m => !m.includes('[')) ? JACKS : Math.min(JACKS, all.reduce((v, m) => Math.max(v, Number(/\d+/.exec(m)![0]) + 1), 0));
  };
  return { inputs: upTo('ins'), outputs: upTo('outs') };
}

/** The module made of a script saved as a preset: under its own name, with its knobs as they were saved. */
export function moduleOfPreset({ name, state }: ModulePreset): LibraryModule {
  const code = state.code ?? STARTER_SCRIPT;
  return moduleFromScript(code, (state.name || name).trim(), name.slice(0, LIMITS.full), { ...jacksUsed(code), knobs: state.params });
}

/** The modules with an id of its own for each: a number is put after one that is there already. */
export function withOwnIds(modules: readonly LibraryModule[]): LibraryModule[] {
  const seen = new Set<string>();
  return modules.map(m => {
    let { id } = m;
    for (let i = 2; seen.has(id); i++) id = m.id.slice(0, 13) + i;
    seen.add(id);
    return id === m.id ? m : { ...m, id };
  });
}
