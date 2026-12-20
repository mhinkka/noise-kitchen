// My sub-patches: sub-patches saved in this browser, to add again from the Add module panel.
import { sanitize, uid } from '../core/patch';
import type { ModuleState } from '../core/types';
import { savedChanged } from './savedChanges';

/** A saved sub-patch: its name and the module itself. */
export interface SavedSub { name: string; saved: string; module: ModuleState }
const KEY = 'modsynth.subs.v1';

/** The saved sub-patches, skipping any that are damaged, by name. */
export function readSubs(): SavedSub[] {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) || '[]');
    if (!Array.isArray(raw)) return [];
    return raw.flatMap(x => {
      const m = sanitize({ modules: [x?.module], cables: [] })?.modules[0];
      return m?.type === 'sub' && m.sub ? [{ name: m.sub.name, saved: String(x.saved ?? ''), module: m }] : [];
    }).sort((a, b) => a.name.localeCompare(b.name));
  } catch { return []; }
}

const write = (list: SavedSub[]) => { try { localStorage.setItem(KEY, JSON.stringify(list)); savedChanged(); return true; } catch { return false; } };

/** Saves a sub-patch under its name, replacing one of the same name; false if storage is unavailable. */
export function saveSub(m: ModuleState) {
  const name = m.sub?.name ?? 'SUB';
  return write([{ name, saved: new Date().toISOString(), module: { ...m, bypass: undefined } }, ...readSubs().filter(x => x.name !== name)]);
}

/** Removes the saved sub-patch of that name. */
export const deleteSub = (name: string) => write(readSubs().filter(x => x.name !== name));

/** Whether a sub-patch of that name is saved. */
export const isSavedSub = (name: string) => readSubs().some(x => x.name === name);

/** A copy of a saved sub-patch (or one from an installed library) to add to the rack, with an id of its own. */
export const freshSub = (s: { module: ModuleState }): ModuleState => ({ ...s.module, id: uid('sub') });
