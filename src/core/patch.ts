// Creating, copying and validating patches.
import { getDef, isKnownType } from '../modules';
import { placeholderFor, restorable } from './placeholder';
import { moduleWithoutLines, sanitizeLines } from './automation';
import { sanitizeCtl } from './controllerKnobs';
import { sanitizeKit } from './kitSounds';
import { sanitizeMulti } from './multi';
import { sanitizeWave } from './wavetable';
import { tidyNote } from './noteText';
import { MAX_SCRIPT } from './scriptCode';
import { sanitizeScenes, withRenamedScenes } from './sceneData';
import { defOf, moduleName, sanitizeSub } from './subpatch';
import { CABLE_COLORS } from './cableColors';
import { tidyDrumLayout } from './drumLayout';
import { tidyGm } from './generalMidi';
import { MAX_DESC, MAX_INSTRUMENT_NAME, tidyCategory, tidyText } from './instrumentInfo';
import { tidyOrigin } from './origin';
import { withoutTrackNote } from './transpose';
import type { Cable, ModType, ModuleState, Patch } from './types';

/** The default cable colours, kept in cableColors.ts; re-exported for the code that has always found them here. */
export { CABLE_COLORS };

/** A random id with a readable prefix, e.g. "vco-k3j9a2xq". Long enough that a song with hundreds of clips does not get the same one twice: with five characters, some did. */
export const uid = (prefix: string) => prefix + '-' + Math.random().toString(36).slice(2, 10);

/** A new module of the given type with default settings, overridden by `over`. */
export function makeModule(type: ModType, id = uid(type), over: Record<string, number> = {}): ModuleState {
  const params: Record<string, number> = {};
  for (const p of getDef(type).params) params[p.id] = p.def;
  return { id, type, params: { ...params, ...over } };
}

/** A copy of the patch in which every module and cable has a new id, so it never collides with the one it replaces. */
export function freshIds(p: Patch): Patch {
  const map = new Map(p.modules.map(m => [m.id, uid(m.type)]));
  return {
    ...p,
    modules: p.modules.map(m => withRenamedScenes({ ...m, id: map.get(m.id)!, params: { ...m.params } }, map)),
    cables: p.cables.map(c => ({ ...c, id: uid('c'), from: { ...c.from, m: map.get(c.from.m)! }, to: { ...c.to, m: map.get(c.to.m)! } })),
  };
}

/** Builds a patch from module states and [from, port, to, port, color index] wire tuples. */
export function buildPatch(modules: ModuleState[], wires: [string, string, string, string, number][]): Patch {
  return {
    modules,
    cables: wires.map(([fm, fp, tm, tp, c], i): Cable =>
      ({ id: 'c' + i, from: { m: fm, p: fp }, to: { m: tm, p: tp }, color: CABLE_COLORS[c % CABLE_COLORS.length] })),
  };
}

/** The starting rack. wired=false leaves the five tutorial connections for the user to patch. */
export function tutorialPatch(wired: boolean): Patch {
  const modules = [
    makeModule('keys', 'keys1'),
    makeModule('vco', 'vco1'),
    makeModule('vcf', 'vcf1', { cutoff: 320, res: 0.35, cv: wired ? 0.45 : 0 }),
    makeModule('adsr', 'adsr1', { a: 0.005, d: 0.35, s: 0.45, r: 0.6 }),
    makeModule('vca', 'vca1'),
    makeModule('audio', 'out1'),
    makeModule('seq', 'seq1'),
    makeModule('lfo', 'lfo1', { rate: 0.3, amp: 0.5 }),
    makeModule('delay', 'dly1'),
    makeModule('scope', 'scope1'),
  ];
  if (!wired) return { modules, cables: [] };
  // The wired voice keeps only the modules it uses; SEQ-8, LFO and DELAY are there to explore in the unwired one
  const used = modules.filter(m => !['seq1', 'lfo1', 'dly1'].includes(m.id));
  return buildPatch(used, [
    ['keys1', 'voct', 'vco1', 'voct', 1],
    ['vco1', 'saw', 'vcf1', 'in', 0],
    ['vcf1', 'lpf', 'vca1', 'in', 3],
    ['vca1', 'out', 'out1', 'l', 2],
    ['keys1', 'gate', 'adsr1', 'gate', 4],
    ['adsr1', 'env', 'vca1', 'cv', 1],
    ['adsr1', 'env', 'vcf1', 'cutoff', 1],
    ['vca1', 'out', 'scope1', 'ch1', 6],
    ['adsr1', 'env', 'scope1', 'ch2', 5],
  ]);
}

/** Keeps the MIDI mappings that name a real knob and a valid controller and channel, or undefined if none do. */
function sanitizeMidi(x: unknown, params: Record<string, number>): ModuleState['midi'] {
  if (!x || typeof x !== 'object') return undefined;
  const ok = (n: unknown, lo: number, hi: number): n is number => Number.isInteger(n) && (n as number) >= lo && (n as number) <= hi;
  const kept = Object.entries(x as Record<string, { cc?: unknown; ch?: unknown }>)
    .filter(([k, v]) => k in params && v && ok(v.cc, 0, 127) && ok(v.ch, 1, 16))
    .map(([k, v]) => [k, { cc: v.cc as number, ch: v.ch as number }]);
  return kept.length ? Object.fromEntries(kept) : undefined;
}

/** Repairs a patch loaded from storage or a file so it only references known modules and ports. Returns null if it is not a patch.
 * keepLines: also the lines its knobs follow, for an instrument in a song; outside one they mean nothing. */
export function sanitize(x: unknown, keepLines = false): Patch | null {
  const p = x as Patch;
  if (!p || !Array.isArray(p.modules) || !Array.isArray(p.cables)) return null;
  const inner = (y: unknown) => sanitize(y, keepLines);
  type Raw = Record<string, unknown> & { id: string; type: string };
  const modules = (p.modules as unknown[])
    .filter((m): m is Raw => !!m && typeof (m as Raw).id === 'string' && typeof (m as Raw).type === 'string')
    // A placeholder whose type is known again turns back into its module; a module of an unknown type becomes a placeholder
    .map(m => (restorable(m, isKnownType) as Raw | null) ?? m)
    .map(m => (isKnownType(m.type) && m.type !== 'missing' ? (m as unknown as ModuleState) : placeholderFor(m, p.cables)))
    .filter(m => m.type !== 'sub' || sanitizeSub(m.sub, inner))
    .map(m => {
      if (m.type === 'missing') return keepLines ? m : moduleWithoutLines(m); // built just above, from the saved data
      const ms = makeModule(m.type, m.id, withoutTrackNote(m.type, Object.fromEntries(Object.entries(m.params || {}).filter((e): e is [string, number] => typeof e[1] === 'number'))));
      if (m.type === 'sub') {
        // A sub-patch keeps only what checks out inside it, and only its own knobs' values
        ms.sub = sanitizeSub(m.sub, inner);
        const knobs = new Set(ms.sub?.knobs.map(k => k.id));
        ms.params = Object.fromEntries(Object.entries(ms.params).filter(([k]) => knobs.has(k)));
        // Knobs left at their default (as in a share link) get it back
        for (const pd of defOf(ms).params) ms.params[pd.id] ??= pd.def;
      }
      if (typeof m.sample === 'string' && m.sample) ms.sample = m.sample.slice(0, 80);
      const multi = m.type === 'multi' && sanitizeMulti(m.multi);
      if (multi) ms.multi = multi;
      const kit = m.type === 'kit' && sanitizeKit(m.kit);
      if (kit) ms.kit = kit;
      const wave = m.type === 'wave' && sanitizeWave(m.wave);
      if (wave) ms.wave = wave;
      if (m.bypass === true) ms.bypass = true;
      if (m.type === 'script' && typeof m.code === 'string') ms.code = m.code.slice(0, MAX_SCRIPT);
      if (m.type === 'script' && typeof m.name === 'string') { const n = moduleName(m.name); if (n) ms.name = n; }
      const text = m.type === 'note' && tidyNote(m.text);
      if (text) ms.text = text;
      if (m.type === 'scenes') { const scenes = sanitizeScenes(m.scenes); if (scenes) ms.scenes = scenes; }
      const midi = sanitizeMidi(m.midi, ms.params);
      if (midi) ms.midi = midi;
      const ctl = sanitizeCtl(m.ctl, ms.params);
      if (ctl) ms.ctl = ctl;
      // A sub-patch keeps the lines of its knobs with the modules inside
      const auto = keepLines && m.type !== 'sub' && sanitizeLines(m.auto, defOf(ms).params);
      if (auto) ms.auto = auto;
      return ms;
    });
  const byId = new Map(modules.map(m => [m.id, m]));
  const cables = p.cables.filter(c => {
    const a = byId.get(c?.from?.m), b = byId.get(c?.to?.m);
    return a && b && defOf(a).outputs.some(o => o.id === c.from.p) && defOf(b).inputs.some(o => o.id === c.to.p);
  });
  const out: Patch = { modules, cables };
  const name = tidyText(p.name, MAX_INSTRUMENT_NAME), desc = tidyText(p.desc, MAX_DESC);
  if (name !== undefined) out.name = name;
  if (desc?.trim()) out.desc = desc;
  const category = tidyCategory(p.category);
  if (category) out.category = category;
  const gm = tidyGm(p.gm);
  if (gm) out.gm = gm;
  const drums = tidyDrumLayout(p.drums);
  if (drums) out.drums = drums;
  const builtin = tidyOrigin(p.builtin);
  if (builtin !== undefined) out.builtin = builtin;
  return out;
}

/** Whether a patch holds, at any level, a placeholder whose type is now known, or a module whose type is no longer known. */
function typesChanged(p: Patch): boolean {
  return p.modules.some(m => (m.type === 'missing' ? !!m.missing && isKnownType(m.missing.type) : !isKnownType(m.type))
    || (!!m.sub && typesChanged(m.sub.patch)));
}

/**
 * The patch checked again after module types were installed or removed: placeholders whose module is
 * now installed come back, and modules no longer installed become placeholders. Returns p itself when
 * nothing changes.
 */
export function recheckTypes(p: Patch): Patch {
  return typesChanged(p) ? sanitize(JSON.parse(JSON.stringify(p)), true) ?? p : p;
}
