// Module library files: new module types written as code (see core/scriptCode.ts), each with its
// knobs, jacks and help text described in JSON. Installing one adds its modules to the Add module panel
// like built-in ones. This file reads and writes the format and turns entries into module definitions;
// modules/scripted.ts makes them playable.
//
// {
//   "format": "noise-kitchen-modules", "version": 1, "name": "My modules", "description": "…",
//   "modules": [{
//     "id": "crush", "name": "CRUSH", "full": "Bit crusher", "family": "fx",
//     "params":  [{ "id": "bits", "label": "Bits", "min": 1, "max": 16, "def": 8, "step": 1, "unit": "" }],
//     "inputs":  [{ "id": "in", "label": "In", "kind": "audio" }],
//     "outputs": [{ "id": "out", "label": "Out", "kind": "audio" }],
//     "doc": { "purpose": "One line for menus", "about": "…", "params": { "bits": "…" } },
//     "code": "class { process(ins, outs, knobs) { … } }"
//   }]
// }
import { hz, param, pct, sec } from './params';
import { familyColor, liveColor, MODULE_GROUPS } from './moduleGroups';
import { MAX_SCRIPT } from './scriptCode';
import type { CustomType, ModuleDef, ModuleDoc, ParamDef, PortDef, PortKind } from './types';

/** The format name written into module library files. */
export const MODULE_LIBRARY_FORMAT = 'noise-kitchen-modules';
/** The newest module library version this app writes and reads. */
export const MODULE_LIBRARY_VERSION = 1;

/** Limits that keep a module's panel drawable and its processor sane. */
export const LIMITS = { modules: 64, params: 16, inputs: 8, outputs: 8, name: 8, full: 40, label: 10, text: 600 } as const;

/** How a knob shows its value. */
export type KnobUnit = '' | '%' | 'Hz' | 's' | 'V' | 'st';
const UNITS: readonly KnobUnit[] = ['', '%', 'Hz', 's', 'V', 'st'];
const KINDS: readonly PortKind[] = ['audio', 'cv', 'gate'];

/** A knob of a module in a library. */
export interface LibraryParam { id: string; label: string; min: number; max: number; def: number; step?: number; exp?: boolean; unit?: KnobUnit }
/** A jack of a module in a library. */
export interface LibraryPort { id: string; label: string; kind: PortKind }
/** A module in a library, as in the file. */
export interface LibraryModule {
  id: string; name: string; full: string; family?: string;
  params: LibraryParam[]; inputs: LibraryPort[]; outputs: LibraryPort[];
  doc: { purpose: string; about: string; params: Record<string, string>; inputs: Record<string, string>; outputs: Record<string, string>; usage: string[] };
  code: string;
}
/** A module library, as in the file. */
export interface ModuleLibrary { name: string; description: string; modules: LibraryModule[] }

/** What reading a file gave: the library, and a line for each module or part left out and why. */
export interface ReadModuleLibrary { library: ModuleLibrary; skipped: string[] }

const isId = (x: unknown): x is string => typeof x === 'string' && /^[a-z][a-z0-9_]{0,15}$/.test(x);
const text = (x: unknown, max: number, fallback = '') => (typeof x === 'string' ? x.trim().slice(0, max) : fallback);
const num = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x);

/** A library name as it appears in module types: lower case, dashes for anything else. */
export const librarySlug = (name: string) => name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 30) || 'library';

/** The module type of module id from library name: "lib:my-modules/crush". */
export const libraryType = (library: string, id: string): CustomType => `lib:${librarySlug(library)}/${id}`;

/** Text strings by id for the ids given, from a doc object's field. */
function texts(x: unknown, ids: string[]): Record<string, string> {
  const o = (x && typeof x === 'object' ? x : {}) as Record<string, unknown>;
  return Object.fromEntries(ids.flatMap(id => (typeof o[id] === 'string' ? [[id, text(o[id], LIMITS.text)]] : [])));
}

function readParam(x: Record<string, unknown>): LibraryParam | string {
  if (!isId(x.id)) return 'a knob needs an id of lower-case letters and digits';
  const min = num(x.min) ? x.min : 0, max = num(x.max) ? x.max : 1;
  if (!(max > min)) return `knob ${x.id}: max must be above min`;
  const exp = x.exp === true && min > 0;
  const step = num(x.step) && x.step > 0 ? x.step : undefined;
  const unit = UNITS.includes(x.unit as KnobUnit) ? (x.unit as KnobUnit) : '';
  const def = Math.min(max, Math.max(min, num(x.def) ? x.def : min));
  return { id: x.id, label: text(x.label, LIMITS.label, x.id), min, max, def, ...(step ? { step } : {}), ...(exp ? { exp } : {}), ...(unit ? { unit } : {}) };
}

function readPorts(x: unknown, max: number, what: string, skipped: string[], name: string): LibraryPort[] {
  const list = Array.isArray(x) ? x : [];
  if (list.length > max) skipped.push(`${name}: only the first ${max} ${what} are kept`);
  const seen = new Set<string>();
  return list.slice(0, max).flatMap((p: Record<string, unknown>) => {
    if (!p || !isId(p.id) || seen.has(p.id)) { skipped.push(`${name}: a jack in ${what} has a missing or repeated id`); return []; }
    seen.add(p.id);
    return [{ id: p.id, label: text(p.label, LIMITS.label, p.id), kind: KINDS.includes(p.kind as PortKind) ? (p.kind as PortKind) : 'audio' }];
  });
}

/** One module entry checked, or the reason it cannot be used. */
function readModule(x: Record<string, unknown>, skipped: string[]): LibraryModule | string {
  if (!x || typeof x !== 'object') return 'an entry is not a module';
  if (!isId(x.id)) return 'a module needs an id of lower-case letters and digits, such as "crush"';
  const name = text(x.name, LIMITS.name, x.id.toUpperCase()).toUpperCase();
  if (typeof x.code !== 'string' || !x.code.trim()) return `${name}: it has no code`;
  if (x.code.length > MAX_SCRIPT) return `${name}: its code is longer than ${MAX_SCRIPT} characters`;
  const rawParams = Array.isArray(x.params) ? x.params : [];
  if (rawParams.length > LIMITS.params) skipped.push(`${name}: only the first ${LIMITS.params} knobs are kept`);
  const seen = new Set<string>();
  const params = rawParams.slice(0, LIMITS.params).flatMap((p: Record<string, unknown>) => {
    const r = readParam(p ?? {});
    if (typeof r === 'string') { skipped.push(`${name}: ${r}`); return []; }
    if (seen.has(r.id)) { skipped.push(`${name}: knob ${r.id} is listed twice`); return []; }
    seen.add(r.id);
    return [r];
  });
  const inputs = readPorts(x.inputs, LIMITS.inputs, 'inputs', skipped, name);
  const outputs = readPorts(x.outputs, LIMITS.outputs, 'outputs', skipped, name);
  if (!outputs.length) return `${name}: it needs at least one output`;
  const d = (x.doc && typeof x.doc === 'object' ? x.doc : {}) as Record<string, unknown>;
  const full = text(x.full, LIMITS.full, name);
  return {
    id: x.id, name, full,
    ...(typeof x.family === 'string' && MODULE_GROUPS.some(g => g.id === x.family) ? { family: x.family } : {}),
    params, inputs, outputs,
    doc: {
      purpose: text(d.purpose, 160, full), about: text(d.about, LIMITS.text * 2, full),
      params: texts(d.params, params.map(p => p.id)), inputs: texts(d.inputs, inputs.map(p => p.id)), outputs: texts(d.outputs, outputs.map(p => p.id)),
      usage: (Array.isArray(d.usage) ? d.usage : []).filter((u): u is string => typeof u === 'string').slice(0, 8).map(u => u.slice(0, LIMITS.text)),
    },
    code: x.code,
  };
}

/** A module library read from a file's text, or null if it is not one (or is from a newer app). Bad entries are skipped and listed. */
export function readModuleLibraryFile(textIn: string): ReadModuleLibrary | null {
  let x: Record<string, unknown>;
  try { x = JSON.parse(textIn); } catch { return null; }
  if (!x || typeof x !== 'object' || x.format !== MODULE_LIBRARY_FORMAT || !Array.isArray(x.modules)) return null;
  if (num(x.version) && x.version > MODULE_LIBRARY_VERSION) return null;
  const { modules, skipped } = readModules(x.modules);
  return { library: { name: text(x.name, 40, 'Imported modules') || 'Imported modules', description: text(x.description, 400), modules }, skipped };
}

/** The modules of a list read from a file, each checked. Bad ones are skipped and listed. */
export function readModules(list: readonly unknown[]): { modules: LibraryModule[]; skipped: string[] } {
  const skipped: string[] = [];
  const ids = new Set<string>();
  const modules = (list as Record<string, unknown>[]).slice(0, LIMITS.modules).flatMap(m => {
    const r = readModule(m, skipped);
    if (typeof r === 'string') { skipped.push(r); return []; }
    if (ids.has(r.id)) { skipped.push(`${r.name}: the id "${r.id}" is used twice`); return []; }
    ids.add(r.id);
    return [r];
  });
  return { modules, skipped };
}

/** The text of a module library file. */
export function writeModuleLibraryFile(lib: ModuleLibrary): string {
  return JSON.stringify({ format: MODULE_LIBRARY_FORMAT, version: MODULE_LIBRARY_VERSION, ...lib }, null, 1);
}

/** Shows a number with up to two decimals, as plain knobs do. */
const plain = (v: number) => String(Math.round(v * 100) / 100);
/** How a knob with each unit shows its value. */
const FORMATS: Record<KnobUnit, (v: number) => string> = {
  '': plain, '%': pct, Hz: hz, s: sec, V: v => plain(v) + ' V', st: v => (v > 0 ? '+' : '') + plain(v) + ' st',
};

/** The knob definition of a library knob. A '%' knob holds 0–1 and shows it as a percentage. */
export function knobDef(p: LibraryParam): ParamDef {
  return param(p.id, p.label, p.min, p.max, p.def, { fmt: FORMATS[p.unit ?? ''], ...(p.step ? { step: p.step } : {}), ...(p.exp ? { exp: true } : {}) });
}

/** The panel width a module needs, in HP: room for its widest row of knobs or jacks, at least 6 HP. */
export function moduleHp(m: { params: unknown[]; inputs: unknown[]; outputs: unknown[] }) {
  const cols = Math.min(4, Math.max(2, m.params.length, m.inputs.length + m.outputs.length > 4 ? 4 : m.inputs.length + m.outputs.length));
  return Math.max(6, cols * 4 + 1);
}

/** The definition of a library module, of type libraryType(library, m.id). */
export function libraryDef(library: string, m: LibraryModule): ModuleDef {
  return liveColor({
    type: libraryType(library, m.id), name: m.name, full: m.full, hp: moduleHp(m), color: familyColor(m.family),
    params: m.params.map(knobDef),
    inputs: m.inputs.map((p): PortDef => ({ id: p.id, label: p.label, kind: p.kind })),
    outputs: m.outputs.map((p): PortDef => ({ id: p.id, label: p.label, kind: p.kind })),
    ...(m.family ? { family: m.family } : {}),
  }, () => familyColor(m.family));
}

/** The help text of a library module, saying where it comes from. */
export function libraryDoc(library: string, m: LibraryModule): ModuleDoc {
  return {
    purpose: m.doc.purpose,
    about: `${m.doc.about}\n\nFrom the module library “${library}”. Its sound is code, run in the browser's audio thread.`.trim(),
    params: m.doc.params, inputs: m.doc.inputs, outputs: m.doc.outputs,
    usage: m.doc.usage,
  };
}
