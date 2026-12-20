// Favourite and recently added entries of the Add module panel: module types, and saved sub-patches.
// Pure list rules; ui/moduleFavouriteStore.ts keeps the lists in this browser.
import type { ModType } from './types';

/** How many recently added entries the menu remembers. */
export const MAX_RECENT = 5;

/**
 * What a favourite or recent entry names: a module type as it is ("vco", "lib:…/…"); one of My
 * sub-patches as "sub:" and its name; a sub-patch from an installed library as "libsub:" and
 * [library, name] in JSON. Sub-patches are found by name, so renaming one drops it from the lists.
 */
export type ShortlistKey = string;

/** The key of one of My sub-patches. */
export const mySubKey = (name: string): ShortlistKey => 'sub:' + name;
/** The key of a sub-patch from an installed library. */
export const libSubKey = (library: string, name: string): ShortlistKey => 'libsub:' + JSON.stringify([library, name]);

/** What a key names: a module type, one of My sub-patches, or a library's sub-patch. */
export type ShortlistTarget = { kind: 'type'; type: ModType } | { kind: 'sub'; name: string } | { kind: 'libsub'; library: string; name: string };

/** Reads a key back; null for one that is damaged. */
export function parseKey(k: ShortlistKey): ShortlistTarget | null {
  if (k.startsWith('sub:')) return k.length > 4 ? { kind: 'sub', name: k.slice(4) } : null;
  if (k.startsWith('libsub:')) {
    try {
      const [library, name] = JSON.parse(k.slice(7));
      return typeof library === 'string' && typeof name === 'string' ? { kind: 'libsub', library, name } : null;
    } catch { return null; }
  }
  return { kind: 'type', type: k as ModType };
}

/** The two lists: favourites in the order they were starred, and recent additions, newest first. */
export interface ModuleShortlists { favourites: ShortlistKey[]; recent: ShortlistKey[] }

/** Stars entry k, or unstars it when it is already a favourite. */
export const toggleFavourite = (favs: readonly ShortlistKey[], k: ShortlistKey): ShortlistKey[] =>
  favs.includes(k) ? favs.filter(x => x !== k) : [...favs, k];

/** Puts k first among the recent additions, once, keeping at most MAX_RECENT. */
export const addRecent = (recent: readonly ShortlistKey[], k: ShortlistKey): ShortlistKey[] =>
  [k, ...recent.filter(x => x !== k)].slice(0, MAX_RECENT);

/**
 * Lists read back from storage, checked: strings only, each once, and only entries exists(k) accepts
 * (a module from a removed library, or a sub-patch deleted or renamed since, is dropped).
 */
export function tidyShortlists(x: unknown, exists: (k: ShortlistKey) => boolean): ModuleShortlists {
  const list = (v: unknown) => (Array.isArray(v) ? [...new Set(v.filter((k): k is string => typeof k === 'string' && exists(k)))] : []);
  const o = (x && typeof x === 'object' ? x : {}) as Record<string, unknown>;
  return { favourites: list(o.favourites), recent: list(o.recent).slice(0, MAX_RECENT) };
}
