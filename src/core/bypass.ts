// Module bypass. A bypassed module keeps its place, cables and settings, but is taken out of the sound:
// signal processors pass their input straight to their output, as if the module were not there, and
// every other module goes quiet. It is done by rewriting the patch the audio engine plays, so the
// engine itself needs no notion of bypass and polyphonic cables work through it as usual.
import { withoutPlaceholders } from './placeholder';
import { flatten } from './subpatch';
import type { Cable, End, ModType, ModuleState, Patch } from './types';

/**
 * The pass-through paths of a module while bypassed: [input, output, input to use when the first is
 * unpatched]. The fallback lets a stereo effect fed only on its left input pass that to both sides,
 * as its normalled right input would. Modules not listed are silent while bypassed.
 */
const THROUGH: Partial<Record<ModType, [string, string, string?][]>> = {
  vcf: [['in', 'lpf']],
  svf: [['in', 'lp']],
  fold: [['in', 'out']],
  vca: [['in', 'out']],
  ring: [['a', 'out']],
  quant: [['in', 'out']],
  slew: [['in1', 'out1'], ['in2', 'out2']],
  atten: [['in1', 'out1'], ['in2', 'out2']],
  comp: [['l', 'outl'], ['r', 'outr', 'l']],
  eq: [['l', 'outl'], ['r', 'outr', 'l']],
  pitch: [['l', 'outl'], ['r', 'outr', 'l']],
  xfade: [['a', 'out'], ['in', 'l', 'a'], ['in', 'r', 'a']],
  gate: [['gate', 'out']],
  chorus: [['l', 'outl'], ['r', 'outr', 'l']],
  delay: [['in', 'out']],
  ddl: [['inl', 'outl'], ['inr', 'outr', 'inl']],
  looper: [['l', 'outl'], ['r', 'outr', 'l']],
  grain: [['l', 'l'], ['r', 'r', 'l']],
  plate: [['l', 'l'], ['r', 'r', 'l']],
  vocoder: [['carrier', 'out']],
  room: [['l', 'l'], ['r', 'r', 'l']],
  scope: [['ch1', 'out1'], ['ch2', 'out2']],
  spectrum: [['in', 'out']],
};

/** Whether a bypassed module of this type passes signal through (an effect) or just goes quiet. */
export const passesThrough = (type: ModType) => !!THROUGH[type];

/** The input feeding output `port` of a bypassed module m, after the fallback, or undefined if it feeds none. */
function throughInput(p: Patch, m: ModuleState, port: string): string | undefined {
  const path = THROUGH[m.type]?.find(([, out]) => out === port);
  if (!path) return undefined;
  const [input, , fallback] = path;
  const patched = (id: string) => p.cables.some(c => c.to.m === m.id && c.to.p === id);
  return patched(input) || !fallback ? input : fallback;
}

/**
 * The patch as the audio engine should play it, with bypassed modules taken out: each cable leaving a
 * pass-through output is joined to whatever feeds the matching input, and every other cable to or from
 * a bypassed module is dropped. Chains of bypassed modules are followed to their first live source.
 * Returns p itself when nothing is bypassed, so the engine sees no change.
 */
export function playedPatch(p: Patch): Patch {
  const off = new Map(p.modules.filter(m => m.bypass).map(m => [m.id, m]));
  if (!off.size) return p;
  const cables: Cable[] = [];
  for (const c of p.cables) {
    if (off.has(c.to.m)) continue; // a bypassed module hears nothing
    for (const src of sources(p, off, c.from, new Set())) {
      // A derived cable keeps an id built from the cables it replaces, so the engine keeps it across edits
      cables.push(src.via ? { ...c, id: `${src.via}>${c.id}`, from: src.end } : c);
    }
  }
  return { modules: p.modules, cables };
}

/** The live outputs a cable starting at `from` really carries, with the ids of the cables bypassed on the way. */
function sources(p: Patch, off: Map<string, ModuleState>, from: End, seen: Set<string>): { end: End; via: string }[] {
  const m = off.get(from.m);
  if (!m) return [{ end: from, via: '' }];
  if (seen.has(m.id)) return []; // a loop of bypassed modules carries nothing
  seen = new Set(seen).add(m.id); // per path, so two routes through one module both count
  const input = throughInput(p, m, from.p);
  if (!input) return [];
  return p.cables
    .filter(c => c.to.m === m.id && c.to.p === input)
    .flatMap(c => sources(p, off, c.from, seen).map(s => ({ end: s.end, via: s.via ? `${s.via}>${c.id}` : c.id })));
}

/**
 * The live output whose signal a jack of a bypassed module shows, or null when it carries nothing:
 * an input shows what its cables bring; a pass-through output shows what its matching input brings.
 */
export function bypassedSignal(p: Patch, moduleId: string, port: string, out: boolean): End | null {
  const off = new Map(p.modules.filter(m => m.bypass).map(m => [m.id, m]));
  const m = off.get(moduleId);
  if (!m) return null;
  const into = out ? throughInput(p, m, port) : port;
  if (!into) return null;
  for (const c of p.cables) {
    if (c.to.m !== moduleId || c.to.p !== into) continue;
    const s = sources(p, off, c.from, new Set())[0];
    if (s) return s.end;
  }
  return null;
}

/** The patch as the audio engine plays it: sub-patches expanded into their modules, placeholders left out, then bypass applied. */
export const enginePatch = (p: Patch) => playedPatch(withoutPlaceholders(flatten(p)));

/** A copy of the patch with the given modules bypassed (on) or back in the sound (off). */
export function setBypass(p: Patch, ids: readonly string[], on: boolean): Patch {
  const set = new Set(ids);
  return {
    ...p,
    modules: p.modules.map(m => {
      if (!set.has(m.id) || !!m.bypass === on) return m;
      const { bypass: _drop, ...rest } = m;
      return on ? { ...rest, bypass: true } : rest;
    }),
  };
}
