// My sub-patches: sub-patches saved in this browser, to add again from the Add module panel.
import { moduleWithoutLines } from '../core/automation';
import { sanitize, uid } from '../core/patch';
import { MAX_NAME } from '../core/subpatch';
import type { ModuleState } from '../core/types';
import type { Removable } from '../core/savings';
import { freeName } from './savedStore';
import { savedChanged } from './savedChanges';
import { savedLists } from './savedLists';

/** A saved sub-patch: its name and the module itself. */
export interface SavedSub { name: string; saved: string; module: ModuleState }
const KEY = 'modsynth.subs.v1';

/** The saved sub-patches, skipping any that are damaged, by name. */
export function readSubs(): SavedSub[] {
  try {
    const raw = JSON.parse(savedLists.getItem(KEY) || '[]');
    if (!Array.isArray(raw)) return [];
    return raw.flatMap(x => {
      const m = sanitize({ modules: [x?.module], cables: [] })?.modules[0];
      return m?.type === 'sub' && m.sub ? [{ name: m.sub.name, saved: String(x.saved ?? ''), module: m }] : [];
    }).sort((a, b) => a.name.localeCompare(b.name));
  } catch { return []; }
}

const write = (list: SavedSub[]) => { try { savedLists.setItem(KEY, JSON.stringify(list)); savedChanged(); return true; } catch { return false; } };

/** Saves a sub-patch under its name, replacing one of the same name; false if storage is unavailable. */
export function saveSub(m: ModuleState) {
  const name = m.sub?.name ?? 'SUB';
  return write([{ name, saved: new Date().toISOString(), module: { ...moduleWithoutLines(m), bypass: undefined } }, ...readSubs().filter(x => x.name !== name)]);
}

/** My sub-patches, as a place to delete them from. */
export const savedSubs: Removable = {
  takeOut(name) {
    const list = readSubs(), gone = list.find(x => x.name === name);
    if (!gone || !write(list.filter(x => x !== gone))) return null;
    return () => {
      const now = readSubs(), free = freeName(name, now.map(x => x.name), MAX_NAME), { module } = gone;
      return write([{ ...gone, name: free, module: { ...module, sub: { ...module.sub!, name: free } } }, ...now]) ? free : null;
    };
  },
};

/** Whether a sub-patch of that name is saved. */
export const isSavedSub = (name: string) => readSubs().some(x => x.name === name);

/** A copy of a saved sub-patch (or one from an installed library) to add to the rack, with an id of its own. */
export const freshSub = (s: { module: ModuleState }): ModuleState => ({ ...s.module, id: uid('sub') });
