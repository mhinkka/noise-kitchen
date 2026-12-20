// The built-in instruments in the Instrument menu: the list of them all, and which names are theirs.
// Each category has its own file here; instruments built from sub-patches, scenes or scripts have theirs.
import { CATEGORIES, type Category } from '../core/instrumentInfo';
import type { Patch } from '../core/types';
import { GETTING_STARTED } from './gettingStarted';
import { BANDS } from './bands';
import { BASS } from './bass';
import { BRASS } from './brass';
import { DRUMS } from './drums';
import { EFFECTS } from './effects';
import { GENERATIVE } from './generative';
import { KEYS_PLUCKS } from './keys';
import { LEADS } from './leads';
import { PADS } from './pads';
import { SEQUENCES } from './sequences';
import { SCENE_PRESETS } from './scenePresets';
import { SCRIPT_PRESETS } from './scriptPresets';
import { SUB_PRESETS } from './subPresets';

/** A ready-made instrument in the Instrument menu. category: its musical role, independent of the modules it uses. */
export interface Preset { name: string; category: Category; desc: string; patch: Patch }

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
  ...PADS,
  ...SEQUENCES,
  ...SUB_PRESETS,
  ...SCENE_PRESETS,
  ...SCRIPT_PRESETS,
];

const presetNames = new Set(PRESETS.map(p => p.name.trim().toLowerCase()));

/**
 * Whether a name is a built-in instrument's. A rack under such a name is that instrument, which
 * cannot be changed for good: it can be saved, or its description edited, only once it is renamed.
 */
export const isPresetName = (name: string) => presetNames.has(name.trim().toLowerCase());
