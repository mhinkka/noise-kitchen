// Module families and their colours. Modules that do similar jobs share a hue, so the rack reads at a
// glance: reds make sound, blues shape it, purples move things, greens are effects. Within a family
// each module gets a slightly different shade of the family's hue.
import type { ModType } from './types';

/** A family of modules with one hue. */
export interface ModuleGroup {
  id: string;
  /** Name shown in menus and docs. */
  label: string;
  /** Hue (0–360), saturation and lightness (%) of the family's middle shade. */
  hue: number; sat: number; light: number;
  /** Members, in the order the Add module panel lists them. */
  types: ModType[];
}

/** Every module family, in the Add module panel's order: from playing, through sound, to output. */
export const MODULE_GROUPS: ModuleGroup[] = [
  { id: 'play', label: 'Play and control', hue: 38, sat: 85, light: 56, types: ['keys', 'midicv', 'trackin', 'input', 'return', 'scenes'] },
  { id: 'time', label: 'Timing and sequencing', hue: 172, sat: 60, light: 48, types: ['clock', 'div', 'euclid', 'seq', 'seq3', 'turing', 'trigs', 'arp'] },
  { id: 'source', label: 'Sound sources', hue: 2, sat: 78, light: 58, types: ['vco', 'macro', 'wave', 'sampler', 'multi', 'noise'] },
  { id: 'drums', label: 'Drums', hue: 328, sat: 72, light: 62, types: ['kick', 'snare', 'hat', 'kit'] },
  { id: 'mod', label: 'Modulation', hue: 272, sat: 68, light: 66, types: ['lfo', 'func', 'adsr', 'follow', 'sh', 'slew'] },
  { id: 'util', label: 'Utilities', hue: 220, sat: 18, light: 62, types: ['quant', 'atten', 'mult', 'switch', 'seqsw', 'logic', 'coin', 'script'] },
  { id: 'filter', label: 'Filters and shaping', hue: 212, sat: 85, light: 60, types: ['vcf', 'svf', 'fold', 'ring', 'vca'] },
  { id: 'mix', label: 'Mixing and dynamics', hue: 82, sat: 55, light: 52, types: ['mix', 'mix8', 'comp', 'eq'] },
  { id: 'fx', label: 'Effects', hue: 150, sat: 62, light: 52, types: ['chorus', 'delay', 'ddl', 'looper', 'grain', 'vocoder', 'room', 'plate'] },
  { id: 'out', label: 'Output and display', hue: 195, sat: 8, light: 78, types: ['scope', 'spectrum', 'audio'] },
  { id: 'layout', label: 'Rack layout', hue: 220, sat: 6, light: 55, types: ['newrow'] },
];

/** Sub-patches: a family of their own, kept out of MODULE_GROUPS since they are made, not added from the list. */
export const SUB_GROUP: ModuleGroup = { id: 'sub', label: 'Sub-patches', hue: 48, sat: 30, light: 70, types: ['sub'] };

/** Placeholders for modules that are not installed: grey, and never listed. */
export const MISSING_GROUP: ModuleGroup = { id: 'missing', label: 'Not installed', hue: 0, sat: 0, light: 55, types: ['missing'] };

/** Modules registered at run time whose family is not one of MODULE_GROUPS (see ModuleDef.family). */
export const CUSTOM_GROUP: ModuleGroup = { id: 'custom', label: 'Custom', hue: 30, sat: 25, light: 60, types: [] };

const byType = new Map<ModType, { group: ModuleGroup; index: number }>();
for (const g of [...MODULE_GROUPS, SUB_GROUP, MISSING_GROUP]) g.types.forEach((t, index) => byType.set(t, { group: g, index }));

/**
 * The family id a module registered at run time asks for (its ModuleDef.family). Set by the module
 * registry (modules/index.ts), which this file cannot import: module files import it as they load.
 */
let customFamily: (type: ModType) => string | undefined = () => undefined;

/** The colour of family id (one of MODULE_GROUPS), or of the Custom family for any other. */
export const familyColor = (id?: string) => groupColor(MODULE_GROUPS.find(g => g.id === id) ?? CUSTOM_GROUP);

/** Lets the module registry tell which family a registered module asks for. */
export function setCustomFamilies(lookup: (type: ModType) => string | undefined) { customFamily = lookup; }

/**
 * The family of a module type. A registered module goes in the family it names, or else under Custom.
 * Throws for a built-in type no family lists, so a new module cannot be forgotten.
 */
export function groupOf(type: ModType): ModuleGroup {
  const e = byType.get(type);
  if (e) return e.group;
  if (type.startsWith('lib:')) { const f = customFamily(type); return MODULE_GROUPS.find(g => g.id === f) ?? CUSTOM_GROUP; }
  throw new Error(`Module type "${type}" is in no group: add it to MODULE_GROUPS`);
}

/** Converts HSL (degrees, %, %) to a #rrggbb colour. */
function hex(h: number, s: number, l: number) {
  const a = (s / 100) * Math.min(l / 100, 1 - l / 100);
  const f = (n: number) => {
    const k = (n + h / 30) % 12;
    const c = l / 100 - a * Math.max(-1, Math.min(k - 3, 9 - k, 1));
    return Math.round(c * 255).toString(16).padStart(2, '0');
  };
  return `#${f(0)}${f(8)}${f(4)}`;
}

/** A family's own colour: the middle shade of its hue, as used for its heading in menus. */
export const groupColor = (g: ModuleGroup) => hex(g.hue, g.sat, g.light);

/**
 * A module type's colour: its family's hue, nudged a little per member (hue spread across ±12°,
 * lightness alternating) so neighbours in a family can still be told apart.
 */
export function moduleColor(type: ModType): string {
  const { group: g, index } = byType.get(type) ?? { group: groupOf(type), index: 0 };
  const n = g.types.length;
  const spread = n > 1 ? (index / (n - 1) - 0.5) * 24 : 0;
  const light = g.light + (index % 2 ? 6 : 0);
  return hex((g.hue + spread + 360) % 360, g.sat, light);
}

/**
 * Splits a list of module types into their families, keeping the list's order: families in the order
 * their first member appears, members in list order. For a ranked list (search results) the family of
 * the best match comes first; for the full list in family order it gives back MODULE_GROUPS.
 */
export function groupTypes(types: ModType[]): { group: ModuleGroup; types: ModType[] }[] {
  const out = new Map<ModuleGroup, ModType[]>();
  for (const t of types) {
    const g = groupOf(t);
    if (!out.has(g)) out.set(g, []);
    out.get(g)!.push(t);
  }
  return [...out].map(([group, members]) => ({ group, types: members }));
}
