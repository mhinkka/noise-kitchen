// An instrument's own name and description, kept in the rack (the Patch) so Undo covers them, and a
// summary of the modules an instrument uses, for menu tooltips and the Instrument properties dialog.
import { defOf, isSub } from './subpatch';
import { instrumentCategories, tidyCategory } from './categories';
import { tidyGm, type GmProgram } from './generalMidi';
import { isSameName } from './origin';
import { onlyArranges } from './rackRows';
import type { ModType, ModuleState, Patch } from './types';

/** Instrument categories live in core/categories.ts; re-exported here for the code that uses both. */
export { CATEGORIES, tidyCategory, type Category } from './categories';

/** Longest instrument name and description, in characters. */
export const MAX_INSTRUMENT_NAME = 60, MAX_DESC = 2000;

/** The name shown for a rack without one. */
export const UNTITLED = 'Untitled';

/** A name or description read back from a file, link or storage: a string within its length, or undefined. */
export const tidyText = (x: unknown, max: number) => (typeof x === 'string' ? x.slice(0, max) : undefined);

/** The instrument's name, for showing: its own, or Untitled when it has none. */
export const instrumentName = (p: Patch) => p.name?.trim() || UNTITLED;

/** An instrument's colour, shown as a bar before its name: its category's, or grey without one. */
export const instrumentColor = (p: Patch) => instrumentCategories.color(p.category);

/** What can be changed about an instrument: its name, description, category ('' for none) and General MIDI program (null for none). */
export interface InstrumentInfo { name?: string; desc?: string; category?: string; gm?: GmProgram | null }

/** The details an example instrument keeps beside its rack. */
export type ExampleInfo = Pick<InstrumentInfo, 'desc' | 'category' | 'gm'>;

/**
 * Patch p with a new name, description, category or MIDI program. An empty description, no category and no program are left
 * out, so instruments without them look the same as before they existed. With another name it is no built-in instrument any more.
 */
export function withInfo(p: Patch, info: InstrumentInfo): Patch {
  const out: Patch = { ...p };
  if (info.name !== undefined) {
    out.name = info.name.slice(0, MAX_INSTRUMENT_NAME);
    if (!isSameName(out.name, p.name)) out.builtin = false; // under another name it is the user's own
  }
  if (info.desc !== undefined) { if (info.desc.trim()) out.desc = info.desc.slice(0, MAX_DESC); else delete out.desc; }
  if (info.category !== undefined) { const c = tidyCategory(info.category); if (c) out.category = c; else delete out.category; }
  if (info.gm !== undefined) { const g = tidyGm(info.gm); if (g) out.gm = g; else delete out.gm; }
  return out;
}

/** The instrument as the user's own, whatever it was made from. */
export const ownInstrument = (p: Patch): Patch => (p.builtin === false ? p : { ...p, builtin: false });

/**
 * One kind of module a rack uses: its name, its colour, and how many there are. For a sub-patch, sub
 * is the number of modules inside and inner the summary of what is inside, sub-patches within included;
 * for any other module, type is its module type.
 */
export interface ModuleUse { name: string; color: string; count: number; type?: ModType; sub?: number; inner?: ModuleUse[] }

/**
 * The modules a rack uses, each kind once with how many there are, in the order they first appear.
 * Sub-patches are told apart by name, and their contents summed up inside them (from the first of a
 * name, as copies of a sub-patch usually hold the same).
 */
export function moduleSummary(p: Patch): ModuleUse[] {
  const uses = new Map<string, ModuleUse>();
  for (const m of p.modules) {
    const d = defOf(m);
    if (onlyArranges(d)) continue; // only arranges the rack
    const key = (isSub(m) ? 'sub:' : '') + d.name, u = uses.get(key);
    if (u) u.count++;
    else uses.set(key, { name: d.name, color: d.color, count: 1,
      ...(isSub(m) ? { sub: m.sub.patch.modules.length, inner: moduleSummary(m.sub.patch) } : { type: m.type }) });
  }
  return [...uses.values()];
}

/** Modules found in a patch: all of one kind, and the patch they are in, if they are in one. */
export interface FoundModules { modules: ModuleState[]; patch?: Patch }

/** The modules that a use in the summary of a patch stands for. path: the use, after the sub-patches it is in, from the outermost; undefined if they are not there. */
export function modulesAt(p: Patch, path: readonly ModuleUse[]): FoundModules | undefined {
  const [u, ...inner] = path, modules = u ? p.modules.filter(m => isSub(m) === (u.sub !== undefined) && defOf(m).name === u.name) : [];
  if (!modules.length) return undefined;
  if (!inner.length) return { modules, patch: p };
  const sub = modules[0].sub;
  return sub && modulesAt(sub.patch, inner);
}

/** A module use as text: "VCO ×2", or "BAND (sub-patch, 3 modules)". */
export function moduleUseText(u: ModuleUse) {
  const sub = u.sub === undefined ? '' : ` (sub-patch, ${u.sub} module${u.sub === 1 ? '' : 's'})`;
  return u.name + sub + (u.count > 1 ? ` ×${u.count}` : '');
}

/** An instrument under the name it was chosen by. info: an example instrument's details, which make it that built-in instrument; others carry their own. */
export const asChosen = (p: Patch, name: string, info?: ExampleInfo): Patch => {
  const out = withInfo(p, { name, desc: info?.desc ?? p.desc ?? '', category: info?.category ?? tidyCategory(p.category) ?? '', gm: info?.gm ?? p.gm ?? null });
  return { ...out, builtin: info ? name : out.builtin ?? false };
};
