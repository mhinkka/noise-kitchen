// Favourite and recently added module types, for the top of the Add module menu. Pure list rules;
// ui/moduleFavouriteStore.ts keeps the lists in this browser.
import type { ModType } from './types';

/** How many recently added module types the menu remembers. */
export const MAX_RECENT = 5;

/** The two lists: favourites in the order they were starred, and recent additions, newest first. */
export interface ModuleShortlists { favourites: ModType[]; recent: ModType[] }

/** Stars type t, or unstars it when it is already a favourite. */
export const toggleFavourite = (favs: readonly ModType[], t: ModType): ModType[] =>
  favs.includes(t) ? favs.filter(x => x !== t) : [...favs, t];

/** Puts t first among the recent additions, once, keeping at most MAX_RECENT. */
export const addRecent = (recent: readonly ModType[], t: ModType): ModType[] =>
  [t, ...recent.filter(x => x !== t)].slice(0, MAX_RECENT);

/**
 * Lists read back from storage, checked: strings only, each once, and only types known(t) accepts
 * (a module from a library that was removed is dropped).
 */
export function tidyShortlists(x: unknown, known: (t: string) => boolean): ModuleShortlists {
  const list = (v: unknown) => (Array.isArray(v) ? [...new Set(v.filter((t): t is string => typeof t === 'string' && known(t)))] : []) as ModType[];
  const o = (x && typeof x === 'object' ? x : {}) as Record<string, unknown>;
  return { favourites: list(o.favourites), recent: list(o.recent).slice(0, MAX_RECENT) };
}
