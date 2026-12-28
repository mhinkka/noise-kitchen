// The built-in instruments in the Instrument menu: the list of them all, and which names are theirs.
// Each category has its own file here; instruments built from sub-patches, scenes or scripts have theirs.
import { CATEGORIES, type Category } from '../core/instrumentInfo';
import type { GmProgram } from '../core/generalMidi';
import { isSameName } from '../core/origin';
import type { Patch } from '../core/types';
import { GETTING_STARTED } from './gettingStarted';
import { BANDS } from './bands';
import { BASS } from './bass';
import { BRASS } from './brass';
import { DRUMS } from './drums';
import { EFFECTS } from './effects';
import { GM_KEYS } from './gm/keys';
import { GM_STRINGS } from './gm/strings';
import { GM_SYNTHS } from './gm/synths';
import { GM_WINDS } from './gm/winds';
import { GENERATIVE } from './generative';
import { KEYS_PLUCKS } from './keys';
import { LEADS } from './leads';
import { METAL } from './metal';
import { PADS } from './pads';
import { SEQUENCES } from './sequences';
import { SCENE_PRESETS } from './scenePresets';
import { SCRIPT_PRESETS } from './scriptPresets';
import { SUB_PRESETS } from './subPresets';

/**
 * A ready-made instrument in the Instrument menu. category: its musical role, independent of the modules it uses.
 * gm: the General MIDI program it stands for; only one of them has each number.
 */
export interface Preset { name: string; category: Category; gm?: GmProgram; desc: string; patch: Patch }

/** Musical categories of instruments, kept in core/instrumentInfo.ts; re-exported for the code that has always found them here. */
export { CATEGORIES, type Category };

/** Every built-in instrument. The menus sort them by name, so the order here does not matter. */
export const PRESETS: Preset[] = [
  ...GETTING_STARTED,
  ...BANDS,
  ...BASS,
  ...BRASS,
  ...DRUMS,
  ...EFFECTS,
  ...GENERATIVE,
  ...KEYS_PLUCKS,
  ...LEADS,
  ...METAL,
  ...PADS,
  ...SEQUENCES,
  ...SUB_PRESETS,
  ...SCENE_PRESETS,
  ...SCRIPT_PRESETS,
  ...GM_KEYS,
  ...GM_STRINGS,
  ...GM_WINDS,
  ...GM_SYNTHS,
];

/** The built-in instruments by name, ignoring case. */
const presetsByName = new Map(PRESETS.map(p => [p.name.trim().toLowerCase(), p]));

/** The built-in instrument of that name, ignoring case. */
export const presetNamed = (name: string): Preset | undefined => presetsByName.get(name.trim().toLowerCase());

/**
 * The built-in instrument that a rack is, with any changes, until it is renamed. It cannot be changed for good: it can be saved, or its
 * description edited, only once it is renamed. Undefined for the user's own, also one with the name of a built-in one. See decision 186.
 */
export const builtinOf = (p: Patch): Preset | undefined => (p.builtin && isSameName(p.name, p.builtin) ? presetNamed(p.builtin) : undefined);

/** Whether a rack is a built-in instrument. */
export const isBuiltin = (p: Patch) => !!builtinOf(p);

/**
 * A rack that is a built-in instrument, or may be by its name, with that instrument's General MIDI program if it has none: songs saved
 * before programs were kept get them this way. Any other rack comes back as it is.
 */
export function withBuiltinGm(p: Patch): Patch {
  const gm = p.gm || p.builtin === false ? undefined : presetNamed(p.name ?? '')?.gm;
  return gm ? { ...p, gm } : p;
}
