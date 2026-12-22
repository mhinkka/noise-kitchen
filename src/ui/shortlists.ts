// Favourites and recent additions as a panel for adding things shows them: the star on an entry, and the two headings
// at the top. Shared by the Add module and Add track panels.
import { useState } from 'react';
import type { ShortlistKey } from '../core/moduleFavourites';
import type { MenuEntry, MenuItem, MenuStar } from './menuLists';
import type { ShortlistStore } from './shortlistStore';

/** A star that makes the entry with shortlist key k a favourite, or stops it being one. */
export function starOf(store: ShortlistStore, favourites: readonly ShortlistKey[], k: ShortlistKey, name: string): MenuStar {
  const on = favourites.includes(k);
  return { on, label: on ? `Remove ${name} from favourites` : `Add ${name} to favourites`, toggle: () => store.toggle(k) };
}

/**
 * Favourites, then recent additions that are not favourites, each under a heading. entry makes the one for a key, with
 * prefix before its menu key to tell it from the same entry further down; null if what it names is gone.
 */
export function shortlistEntries(favourites: readonly ShortlistKey[], recent: readonly ShortlistKey[],
  entry: (k: ShortlistKey, prefix: string) => MenuItem | null): MenuEntry[] {
  const under = (key: string, label: string, keys: readonly ShortlistKey[]): MenuEntry[] => {
    const items = keys.map(k => entry(k, key + ':')).filter((e): e is MenuItem => !!e);
    return items.length ? [{ kind: 'head', key, label }, ...items] : [];
  };
  return [...under('fav', 'Favourites', favourites), ...under('rec', 'Recently added', recent.filter(k => !favourites.includes(k)))];
}

/**
 * The recent additions to show, and what reads them again. Adding something moves it to the top of the list. That is
 * to show once the mouse has left the panel, as everything under it would otherwise move away from the pointer
 * between two clicks.
 */
export function useRecent(store: ShortlistStore): [readonly ShortlistKey[], () => void] {
  const [recent, setRecent] = useState(() => store.read().recent);
  return [recent, () => setRecent(store.read().recent)];
}
