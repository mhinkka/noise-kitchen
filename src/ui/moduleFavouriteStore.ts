// Favourite and recently added entries of the Add module panel, kept in this browser (localStorage).
// See core/moduleFavourites.ts for what an entry's key names.
import { addRecent, parseKey, tidyShortlists, toggleFavourite, type ModuleShortlists, type ShortlistKey } from '../core/moduleFavourites';
import { isKnownType } from '../modules';
import { savedChanged } from './savedChanges';
import { readInstalled } from './subLibraries';
import { readSubs } from './subLibrary';

const KEY = 'modsynth.modfavs.v1';

/** Whether the module type or saved sub-patch a key names is still there. */
function exists(k: ShortlistKey) {
  const t = parseKey(k);
  if (!t) return false;
  if (t.kind === 'type') return isKnownType(t.type);
  if (t.kind === 'sub') return readSubs().some(s => s.name === t.name);
  return readInstalled().some(l => l.name === t.library && l.subs.some(s => s.name === t.name));
}

/** Both lists, without entries that are gone. */
export function readShortlists(): ModuleShortlists {
  let raw: unknown = {};
  try { raw = JSON.parse(localStorage.getItem(KEY) || '{}'); } catch { /* damaged: start empty */ }
  return tidyShortlists(raw, exists);
}

const write = (s: ModuleShortlists) => { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* storage full or blocked: the lists just are not kept */ } };

/** Stars the entry k, or unstars it. */
export function toggleFavouriteEntry(k: ShortlistKey) {
  const s = readShortlists();
  write({ ...s, favourites: toggleFavourite(s.favourites, k) });
  savedChanged();
}

/** Notes that the entry k was just added. Does not tell of the change: see ModulePalette for when it shows. */
export function noteAdded(k: ShortlistKey) {
  const s = readShortlists();
  write({ ...s, recent: addRecent(s.recent, k) });
}
