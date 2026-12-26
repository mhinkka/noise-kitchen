// Module presets kept in this browser, by module type. See core/modulePresets.ts.
import { checkPresetState, presetName, presetOf, type ModulePreset } from '../core/modulePresets';
import type { ModType, ModuleState } from '../core/types';
import { savedLists } from './savedLists';

const KEY = 'modsynth.modpresets.v1';

/** Every saved preset, skipping any that are damaged. */
export function readAllPresets(): ModulePreset[] {
  try {
    const raw = JSON.parse(savedLists.getItem(KEY) || '[]');
    if (!Array.isArray(raw)) return [];
    return raw.flatMap(x => {
      const state = checkPresetState(x?.state), name = presetName(String(x?.name ?? ''));
      return state && name && typeof x.type === 'string' ? [{ name, type: x.type as ModType, saved: String(x.saved ?? ''), state }] : [];
    });
  } catch { return []; }
}

const write = (list: ModulePreset[]) => { try { savedLists.setItem(KEY, JSON.stringify(list)); return true; } catch { return false; } };

/** The saved presets for modules of type t, by name. */
export const presetsFor = (t: ModType) => readAllPresets().filter(x => x.type === t).sort((a, b) => a.name.localeCompare(b.name));

/**
 * Saves module m's settings as preset `name` for its type, replacing one of the same name. Returns
 * whether one was replaced, or null if the name is empty or the browser would not store it.
 */
export function savePreset(m: ModuleState, name: string): { replaced: boolean } | null {
  const n = presetName(name);
  if (!n) return null;
  const all = readAllPresets(), same = (x: ModulePreset) => x.type === m.type && x.name.toLowerCase() === n.toLowerCase();
  const replaced = all.some(same);
  const ok = write([...all.filter(x => !same(x)), { name: n, type: m.type, saved: new Date().toISOString(), state: presetOf(m) }]);
  return ok ? { replaced } : null;
}

/** Removes the preset `name` of type t. */
export const deletePreset = (t: ModType, name: string) => write(readAllPresets().filter(x => !(x.type === t && x.name === name)));
