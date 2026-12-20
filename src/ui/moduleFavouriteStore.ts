// Favourite and recently added entries of the Add module panel.
// See core/moduleFavourites.ts for what an entry's key names.
import { parseKey } from '../core/moduleFavourites';
import { isKnownType } from '../modules';
import { ShortlistStore } from './shortlistStore';
import { readInstalled } from './subLibraries';
import { readSubs } from './subLibrary';

/** The module lists. An entry is there while its module type or saved sub-patch is. */
export const moduleShortlists = new ShortlistStore('modsynth.modfavs.v1', k => {
  const t = parseKey(k);
  if (!t) return false;
  if (t.kind === 'type') return isKnownType(t.type);
  if (t.kind === 'sub') return readSubs().some(s => s.name === t.name);
  return readInstalled().some(l => l.name === t.library && l.subs.some(s => s.name === t.name));
});
