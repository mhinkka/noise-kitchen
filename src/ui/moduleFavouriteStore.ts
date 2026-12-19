// Favourite and recently added module types, kept in this browser (localStorage). See core/moduleFavourites.ts.
import { addRecent, tidyShortlists, toggleFavourite, type ModuleShortlists } from '../core/moduleFavourites';
import type { ModType } from '../core/types';
import { isKnownType } from '../modules';

const KEY = 'modsynth.modfavs.v1';

/** Both lists, without types this app no longer knows. */
export function readShortlists(): ModuleShortlists {
  try { return tidyShortlists(JSON.parse(localStorage.getItem(KEY) || '{}'), isKnownType); } catch { return tidyShortlists({}, isKnownType); }
}

const write = (s: ModuleShortlists) => { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* storage full or blocked: the lists just are not kept */ } };

/** Stars module type t, or unstars it. */
export function toggleFavouriteType(t: ModType) {
  const s = readShortlists();
  write({ ...s, favourites: toggleFavourite(s.favourites, t) });
}

/** Notes that a module of type t was just added from the menu. */
export function noteAdded(t: ModType) {
  const s = readShortlists();
  write({ ...s, recent: addRecent(s.recent, t) });
}
