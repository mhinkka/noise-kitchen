// Sub-patches: several modules and their cables wrapped into one module, showing only the knobs and
// jacks chosen for it. The rack treats a sub-patch as a single module; the audio engine never sees it,
// because the patch it plays has every sub-patch expanded back into its modules (see flatten), much as
// bypass works. Sub-patches can hold sub-patches.
import { liveColor } from './moduleGroups';
import { samplesOf } from './multi';
import { getDef, getSpec } from '../modules';
import { isPlaceholder, placeholderDef } from './placeholder';
import { withRenamedScenes } from './sceneData';
import type { Cable, End, ModuleDef, ModuleDoc, ModuleSpec, ModuleState, ParamDef, Patch, PortDef } from './types';

/** A jack on a sub-patch: an input feeds every inner jack in ends; an output carries ends[0]. */
export interface SubPort { id: string; label: string; ends: End[] }

/** A knob on a sub-patch: it sets parameter p of inner module m. */
export interface SubKnob { id: string; label: string; m: string; p: string }

/** What a sub-patch module holds. */
export interface SubPatch {
  /** Its name, shown on its panel. */
  name: string;
  /** The modules and cables inside it. */
  patch: Patch;
  ins: SubPort[];
  outs: SubPort[];
  knobs: SubKnob[];
}

/** Most knobs and jacks a sub-patch panel shows, so it fits the rack's height. */
export const MAX_KNOBS = 12, MAX_PORTS = 16;
/** Longest sub-patch name. */
export const MAX_NAME = 12;

/** A name for a module as panels show it: trimmed, in capitals, at most MAX_NAME letters; '' for none. */
export const moduleName = (raw: string) => raw.trim().toUpperCase().slice(0, MAX_NAME);

/** Whether a module is a sub-patch holding modules. */
export const isSub = (m: ModuleState): m is ModuleState & { sub: SubPatch } => m.type === 'sub' && !!m.sub;

// ---------------------------------------------------------------------------------------------------
// Definitions: a sub-patch's knobs and jacks differ from one to the next, so its definition is made
// from what it holds. Ordinary modules have one definition per type.

const defs = new WeakMap<SubPatch, ModuleDef>();
const specs = new WeakMap<SubPatch, ModuleSpec>();

/** The parameter of inner module m with id p, or undefined. */
function innerParam(s: SubPatch, m: string, p: string): ParamDef | undefined {
  const im = s.patch.modules.find(x => x.id === m);
  return im ? defOf(im).params.find(x => x.id === p) : undefined;
}

/** The port definition of an inner jack, or undefined. */
function innerPort(s: SubPatch, e: End, out: boolean): PortDef | undefined {
  const im = s.patch.modules.find(x => x.id === e.m);
  return im ? (out ? defOf(im).outputs : defOf(im).inputs).find(x => x.id === e.p) : undefined;
}

/** Panel width in HP and knob columns for a sub-patch, the narrowest that fits its knobs and jacks in the rack's height. */
export function subLayout(s: SubPatch) {
  const rows = (n: number, cols: number) => Math.ceil(n / cols);
  // Each column is wide enough for its longest knob label (about 6.5 px a letter, 15 px an HP), up to 6 HP
  const longest = Math.max(0, ...s.knobs.map(k => k.label.length));
  const colHp = Math.min(6, Math.max(3.1, (longest * 6.5 + 10) / 15));
  for (let cols = 3; cols < 8; cols++) {
    const height = rows(s.knobs.length, cols) * 82 + (rows(s.ins.length, cols) + rows(s.outs.length, cols)) * 54;
    if (height <= 300) return { cols, hp: Math.ceil(cols * colHp) + 1 };
  }
  return { cols: 8, hp: Math.ceil(8 * colHp) + 1 };
}

/** The definition of a module: its type's, or for a sub-patch one made from what it holds, or for a placeholder the jacks it kept. */
export function defOf(m: ModuleState): ModuleDef {
  if (isPlaceholder(m)) return placeholderDef(m, getDef('missing'));
  if (!isSub(m)) return m.name ? named(getDef(m.type), m.name) : getDef(m.type);
  let d = defs.get(m.sub);
  if (!d) {
    const s = m.sub, base = getDef('sub');
    d = liveColor({
      ...base,
      name: s.name || base.name,
      hp: subLayout(s).hp,
      params: s.knobs.flatMap(k => { const pd = innerParam(s, k.m, k.p); return pd ? [{ ...pd, id: k.id, label: k.label }] : []; }),
      inputs: s.ins.map(x => ({ id: x.id, label: x.label, kind: (x.ends[0] && innerPort(s, x.ends[0], false)?.kind) || 'audio' })),
      outputs: s.outs.map(x => {
        const pd = x.ends[0] && innerPort(s, x.ends[0], true);
        return { id: x.id, label: x.label, kind: pd?.kind ?? 'audio', ...(pd?.poly ? { poly: pd.poly } : {}) };
      }),
    }, () => base.color);
    defs.set(m.sub, d);
  }
  return d;
}

/** The name of inner module id, for labels such as "VCF Cutoff". */
const innerName = (s: SubPatch, id: string) => {
  const im = s.patch.modules.find(x => x.id === id);
  return im ? defOf(im).name : '?';
};

/** Definitions and specs of modules given a name, by type and name, so a panel gets the same object each time. */
const namedDefs = new Map<string, ModuleDef>();
const namedSpecs = new Map<string, ModuleSpec>();

/** def under the name given to a module (its full name, telling what kind of module it is, stays). */
function named(def: ModuleDef, name: string): ModuleDef {
  const key = `${def.type}\n${name}`;
  let d = namedDefs.get(key);
  if (!d) namedDefs.set(key, d = liveColor({ ...def, name }, () => def.color));
  return d;
}

/** The spec a module's panel is drawn from: its type's, or for a sub-patch one with its own definition and help. */
export function specOf(m: ModuleState): ModuleSpec {
  const base = getSpec(m.type);
  if (isPlaceholder(m)) return { ...base, def: defOf(m) };
  if (!isSub(m) && m.name) {
    const key = `${m.type}\n${m.name}`;
    let sp = namedSpecs.get(key);
    if (!sp) namedSpecs.set(key, sp = { ...base, def: named(base.def, m.name) });
    return sp;
  }
  if (!isSub(m)) return base;
  let sp = specs.get(m.sub);
  if (!sp) {
    const s = m.sub;
    // Each knob and jack is described by what it reaches inside
    const tip = (ends: End[], out: boolean) => ends.map(e => {
      const im = s.patch.modules.find(x => x.id === e.m);
      const text = im && (out ? specOf(im).doc.outputs : specOf(im).doc.inputs)[e.p];
      return `${innerName(s, e.m)} ${innerPort(s, e, out)?.label ?? e.p}${text ? `: ${text}` : ''}`;
    }).join(' · ');
    const doc: ModuleDoc = {
      ...base.doc,
      params: Object.fromEntries(s.knobs.map(k => {
        const im = s.patch.modules.find(x => x.id === k.m);
        const text = im && specOf(im).doc.params[k.p];
        return [k.id, `Sets ${innerName(s, k.m)} ${innerParam(s, k.m, k.p)?.label ?? k.p} inside.${text ? ' ' + text : ''}`];
      })),
      inputs: Object.fromEntries(s.ins.map(x => [x.id, 'Feeds ' + tip(x.ends, false)])),
      outputs: Object.fromEntries(s.outs.map(x => [x.id, 'From ' + tip(x.ends, true)])),
    };
    sp = { ...base, def: defOf(m), doc };
    specs.set(m.sub, sp);
  }
  return sp;
}

// ---------------------------------------------------------------------------------------------------
// Flattening: the patch with every sub-patch replaced by its modules, for the audio engine.

/** One level of a patch expanded, and where each of its sub-patches' jacks leads in the expanded patch. */
interface Expansion {
  modules: ModuleState[];
  cables: Cable[];
  /** "subId:port" → the expanded inner jacks a sub-patch input feeds. */
  ins: Map<string, End[]>;
  /** "subId:port" → the expanded inner output a sub-patch output carries. */
  outs: Map<string, End>;
}

/** The inner patch of a sub-patch with its knobs' values written into the inner modules. */
export function withKnobs(m: ModuleState & { sub: SubPatch }): Patch {
  const knobs = new Map<string, [string, number][]>();
  for (const k of m.sub.knobs) {
    const v = m.params[k.id];
    if (v !== undefined) knobs.set(k.m, [...(knobs.get(k.m) ?? []), [k.p, v]]);
  }
  return {
    cables: m.sub.patch.cables,
    modules: m.sub.patch.modules.map(im => {
      const set = knobs.get(im.id);
      return set ? { ...im, params: { ...im.params, ...Object.fromEntries(set) } } : im;
    }),
  };
}

/** The inner patch as it plays: knob values applied, and every inner module bypassed if the sub-patch is. */
function played(m: ModuleState & { sub: SubPatch }): Patch {
  const p = withKnobs(m);
  return m.bypass ? { ...p, modules: p.modules.map(im => ({ ...im, bypass: true })) } : p;
}

/** Expands the patch, naming every module inside a sub-patch "subId/innerId" (prefix holds the outer ones). */
function expand(p: Patch, prefix: string): Expansion {
  const out: Expansion = { modules: [], cables: [], ins: new Map(), outs: new Map() };
  for (const m of p.modules) {
    const id = prefix + m.id;
    if (!isSub(m)) { out.modules.push(m.id === id ? m : { ...m, id }); continue; }
    const inner = expand(played(m), id + '/');
    out.modules.push(...inner.modules);
    out.cables.push(...inner.cables);
    // A port reaching a sub-patch inside follows it on to that one's jacks
    const inEnd = (e: End) => inner.ins.get(`${e.m}:${e.p}`) ?? [{ m: id + '/' + e.m, p: e.p }];
    const outEnd = (e: End) => inner.outs.get(`${e.m}:${e.p}`) ?? { m: id + '/' + e.m, p: e.p };
    for (const x of m.sub.ins) out.ins.set(`${m.id}:${x.id}`, x.ends.flatMap(inEnd));
    for (const x of m.sub.outs) if (x.ends[0]) out.outs.set(`${m.id}:${x.id}`, outEnd(x.ends[0]));
  }
  const subs = new Set(p.modules.filter(isSub).map(m => m.id));
  for (const c of p.cables) {
    // A cable from a sub-patch leaves from the inner output behind its jack; one into it reaches every inner jack behind that
    const src = subs.has(c.from.m) ? out.outs.get(`${c.from.m}:${c.from.p}`) : { m: prefix + c.from.m, p: c.from.p };
    if (!src) continue;
    const dsts = subs.has(c.to.m) ? out.ins.get(`${c.to.m}:${c.to.p}`) ?? [] : [{ m: prefix + c.to.m, p: c.to.p }];
    dsts.forEach((to, i) => out.cables.push({ ...c, id: prefix + c.id + (dsts.length > 1 ? `#${i}` : ''), from: src, to }));
  }
  return out;
}

/** Whether module id of patch p is a sub-patch. */
const isSubId = (p: Patch, id: string) => p.modules.some(m => m.id === id && isSub(m));

const flatCache = new WeakMap<Patch, Expansion>();
/** The expansion of a whole patch, worked out once per patch. */
function expansion(p: Patch) {
  let e = flatCache.get(p);
  if (!e) flatCache.set(p, (e = expand(p, '')));
  return e;
}

/** Whether the patch holds any sub-patch. */
export const hasSubs = (p: Patch) => p.modules.some(isSub);

/** The ids of the samples a patch uses, each once, inside sub-patches too. */
export const sampleIds = (p: Patch): string[] => [...new Set(flatten(p).modules.flatMap(samplesOf))];

/**
 * The patch with every sub-patch replaced by the modules inside it, as the audio engine plays it.
 * Inner modules are named "subId/innerId", so they never clash with the rack's own. Returns p itself
 * when it holds no sub-patch.
 */
export function flatten(p: Patch): Patch {
  if (!hasSubs(p)) return p;
  const e = expansion(p);
  return { modules: e.modules, cables: e.cables };
}

/**
 * Where a sub-patch jack leads in the flattened patch: an output's inner output, or the first inner
 * jack an input feeds. Other modules' jacks lead to themselves. null for a sub-patch jack leading nowhere.
 */
export function flatJack(p: Patch, moduleId: string, port: string, out: boolean): End | null {
  if (!isSubId(p, moduleId)) return { m: moduleId, p: port };
  const e = expansion(p);
  return (out ? e.outs.get(`${moduleId}:${port}`) : e.ins.get(`${moduleId}:${port}`)?.[0]) ?? null;
}

// ---------------------------------------------------------------------------------------------------
// Making, changing and undoing sub-patches. Each returns a new patch; the old one is left untouched.

/** "VCF In"-style default labels, with the module name added only where two would read the same. */
function labels(s: SubPatch, ends: End[], out: boolean) {
  const plain = ends.map(e => innerPort(s, e, out)?.label ?? e.p);
  return plain.map((l, i) => (plain.indexOf(l) !== plain.lastIndexOf(l) ? `${innerName(s, ends[i].m)} ${l}` : l));
}

/**
 * Wraps the modules ids of patch p into a sub-patch named name, placed where the first of them was.
 * Cables between them go inside. Each source outside feeding them becomes one input jack (feeding every
 * inner jack it fed), and each inner output feeding modules outside becomes one output jack; the
 * outside cables are moved onto those jacks, so the sound does not change. No knobs are shown yet.
 */
export function makeSub(p: Patch, ids: readonly string[], name: string, id: string): Patch {
  const set = new Set(ids);
  const inside = p.modules.filter(m => set.has(m.id));
  const crossIn = p.cables.filter(c => !set.has(c.from.m) && set.has(c.to.m));
  const crossOut = p.cables.filter(c => set.has(c.from.m) && !set.has(c.to.m));
  const key = (e: End) => `${e.m}:${e.p}`;
  // Inputs: one per outside source, in order of first appearance
  const sources = [...new Map(crossIn.map(c => [key(c.from), c.from])).values()].slice(0, MAX_PORTS / 2);
  const outsFrom = [...new Map(crossOut.map(c => [key(c.from), c.from])).values()].slice(0, MAX_PORTS / 2);
  const sub: SubPatch = { name: name.slice(0, MAX_NAME), patch: { modules: inside, cables: p.cables.filter(c => set.has(c.from.m) && set.has(c.to.m)) }, ins: [], outs: [], knobs: [] };
  const inEnds = sources.map(src => [...new Map(crossIn.filter(c => key(c.from) === key(src)).map(c => [key(c.to), c.to])).values()]);
  const inLabels = labels(sub, inEnds.map(e => e[0]), false), outLabels = labels(sub, outsFrom, true);
  sub.ins = inEnds.map((ends, i) => ({ id: `i${i + 1}`, label: inLabels[i], ends }));
  sub.outs = outsFrom.map((e, i) => ({ id: `o${i + 1}`, label: outLabels[i], ends: [e] }));
  const portOfSource = new Map(sources.map((s, i) => [key(s), sub.ins[i].id]));
  const portOfOut = new Map(outsFrom.map((s, i) => [key(s), sub.outs[i].id]));
  // Outside cables move onto the new jacks; several cables from one source into it become one
  const cables: Cable[] = [];
  const seen = new Set<string>();
  for (const c of p.cables) {
    if (set.has(c.from.m) && set.has(c.to.m)) continue;
    let nc = c;
    if (set.has(c.to.m)) { const port = portOfSource.get(key(c.from)); if (!port) continue; nc = { ...c, to: { m: id, p: port } }; }
    else if (set.has(c.from.m)) { const port = portOfOut.get(key(c.from)); if (!port) continue; nc = { ...c, from: { m: id, p: port } }; }
    const k = `${key(nc.from)}>${key(nc.to)}`;
    if (seen.has(k)) continue;
    seen.add(k);
    cables.push(nc);
  }
  const at = p.modules.findIndex(m => set.has(m.id));
  const rest = p.modules.filter(m => !set.has(m.id));
  const mod: ModuleState = { id, type: 'sub', params: {}, sub };
  return { ...p, modules: [...rest.slice(0, at), mod, ...rest.slice(at)], cables };
}

/**
 * Unpacks sub-patch id back into its modules, where it stood, with its knob settings written into them
 * and its outside cables reconnected to the inner jacks. Inner modules whose ids are taken in the rack
 * get new ones (as after pasting a sub-patch twice). newId makes those ids.
 */
export function ungroup(p: Patch, id: string, newId: (type: string) => string): { patch: Patch; ids: string[] } {
  const m = p.modules.find(x => x.id === id);
  if (!m || !isSub(m)) return { patch: p, ids: [] };
  const inner = played(m);
  const taken = new Set(p.modules.filter(x => x.id !== id).map(x => x.id));
  const rename = new Map(inner.modules.map(im => [im.id, taken.has(im.id) ? newId(im.type) : im.id]));
  const r = (e: End): End => ({ m: rename.get(e.m)!, p: e.p });
  const modules = inner.modules.map(im => withRenamedScenes({ ...im, id: rename.get(im.id)! }, rename));
  const cables: Cable[] = inner.cables.map(c => ({ ...c, from: r(c.from), to: r(c.to) }));
  for (const c of p.cables) {
    if (c.to.m === id) {
      const ends = m.sub.ins.find(x => x.id === c.to.p)?.ends ?? [];
      ends.forEach((e, i) => cables.push({ ...c, id: c.id + (i ? `-${i}` : ''), to: r(e) }));
    } else if (c.from.m === id) {
      const e = m.sub.outs.find(x => x.id === c.from.p)?.ends[0];
      if (e) cables.push({ ...c, from: r(e) });
    } else cables.push(c);
  }
  const at = p.modules.findIndex(x => x.id === id);
  return {
    patch: { ...p, modules: [...p.modules.slice(0, at), ...modules, ...p.modules.slice(at + 1)], cables },
    ids: modules.map(x => x.id),
  };
}

/**
 * Changes sub-patch id's name, jack labels and shown knobs. Knobs no longer shown leave their value in
 * the inner module; newly shown knobs start from the inner module's value, so nothing jumps.
 */
export function editSub(p: Patch, id: string, change: { name: string; ins: SubPort[]; outs: SubPort[]; knobs: SubKnob[] }): Patch {
  return pruneSub({
    ...p,
    modules: p.modules.map(m => {
      if (m.id !== id || !isSub(m)) return m;
      const inner = withKnobs(m); // the inner patch with the old knobs' values written in
      const params: Record<string, number> = {};
      for (const k of change.knobs) {
        const v = inner.modules.find(x => x.id === k.m)?.params[k.p];
        if (v !== undefined) params[k.id] = v;
      }
      const sub: SubPatch = {
        name: change.name.trim().slice(0, MAX_NAME) || m.sub.name,
        patch: inner,
        ins: change.ins, outs: change.outs, knobs: change.knobs.slice(0, MAX_KNOBS),
      };
      return { ...m, params, sub };
    }),
  }, id);
}

/** Every knob of every module inside, as candidates to show on the sub-patch, with default labels. */
export function knobChoices(s: SubPatch): (SubKnob & { module: string })[] {
  const all = s.patch.modules.flatMap(im => defOf(im).params.map(pd => ({ m: im.id, p: pd.id, label: pd.label, module: defOf(im).name })));
  return all.map((k, i) => ({ id: `k${i + 1}`, ...k }));
}

/**
 * A sub-patch read from storage or a file, checked like a patch: inner modules, cables and the jacks
 * and knobs pointing at them must all exist. sanitizePatch is the patch checker, passed in to avoid a
 * circular import. Returns undefined if it is not a usable sub-patch.
 */
export function sanitizeSub(x: unknown, sanitizePatch: (x: unknown) => Patch | null): SubPatch | undefined {
  const s = x as SubPatch;
  if (!s || typeof s !== 'object') return undefined;
  const patch = sanitizePatch(s.patch);
  if (!patch) return undefined;
  const sub: SubPatch = { name: String(s.name ?? 'SUB').slice(0, MAX_NAME), patch, ins: [], outs: [], knobs: [] };
  const okEnd = (e: End, out: boolean) => !!e && typeof e.m === 'string' && typeof e.p === 'string' && !!innerPort(sub, e, out);
  const ports = (xs: unknown, out: boolean) => (Array.isArray(xs) ? xs : []).slice(0, MAX_PORTS)
    .map((q: SubPort) => ({ id: String(q?.id ?? ''), label: String(q?.label ?? '').slice(0, 24), ends: (Array.isArray(q?.ends) ? q.ends : []).filter(e => okEnd(e, out)).map(e => ({ m: e.m, p: e.p })) }))
    .filter(q => q.id && q.ends.length);
  sub.ins = ports(s.ins, false);
  sub.outs = ports(s.outs, true);
  sub.knobs = (Array.isArray(s.knobs) ? s.knobs : []).slice(0, MAX_KNOBS)
    .filter(k => k && typeof k.id === 'string' && innerParam(sub, k.m, k.p))
    .map(k => ({ id: k.id, label: String(k.label ?? '').slice(0, 24), m: k.m, p: k.p }));
  return sub;
}

/**
 * Keeps sub-patch id of patch p consistent with what is inside it: jacks lose inner jacks that are gone
 * (and go when none is left, with the cables plugged into them), knobs go when their inner knob is gone.
 */
export function pruneSub(p: Patch, id: string): Patch {
  const m = p.modules.find(x => x.id === id);
  if (!m || !isSub(m)) return p;
  const s = m.sub;
  const keep = (xs: SubPort[], out: boolean) => xs
    .map(x => ({ ...x, ends: x.ends.filter(e => innerPort(s, e, out)) }))
    .filter(x => x.ends.length);
  const ins = keep(s.ins, false), outs = keep(s.outs, true);
  const knobs = s.knobs.filter(k => innerParam(s, k.m, k.p));
  const same = JSON.stringify([ins, outs, knobs]) === JSON.stringify([s.ins, s.outs, s.knobs]);
  const inIds = new Set(ins.map(x => x.id)), outIds = new Set(outs.map(x => x.id));
  const cables = p.cables.filter(c => (c.to.m !== id || inIds.has(c.to.p)) && (c.from.m !== id || outIds.has(c.from.p)));
  if (same && cables.length === p.cables.length) return p;
  const kept = new Set(knobs.map(k => k.id));
  const sub: SubPatch = same ? s : { ...s, ins, outs, knobs };
  return {
    ...p,
    cables,
    modules: p.modules.map(x => (x === m ? { ...m, sub, params: Object.fromEntries(Object.entries(m.params).filter(([k]) => kept.has(k))) } : x)),
  };
}

/** Every jack inside a sub-patch, to offer as a new jack for it: module name, jack label and where it is. */
export function jackChoices(s: SubPatch, out: boolean): { e: End; label: string; module: string }[] {
  return s.patch.modules.flatMap(im => (out ? defOf(im).outputs : defOf(im).inputs)
    .map(pd => ({ e: { m: im.id, p: pd.id }, label: pd.label, module: defOf(im).name })));
}
