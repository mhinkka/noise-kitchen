// Favourite and recently added entries of a panel for adding things, kept in this browser (localStorage).
import { addRecent, tidyShortlists, toggleFavourite, type ModuleShortlists, type ShortlistKey } from '../core/moduleFavourites';
import { savedChanged } from './savedChanges';

/** Both lists of one panel. */
export class ShortlistStore {
  /** key: the storage key; exists: whether what an entry's key names is still there. */
  constructor(private readonly key: string, private readonly exists: (k: ShortlistKey) => boolean) {}

  /** Both lists, without entries that are gone. */
  read(): ModuleShortlists {
    let raw: unknown = {};
    try { raw = JSON.parse(localStorage.getItem(this.key) || '{}'); } catch { /* damaged: start empty */ }
    return tidyShortlists(raw, this.exists);
  }

  private write(s: ModuleShortlists) {
    try { localStorage.setItem(this.key, JSON.stringify(s)); } catch { /* storage full or blocked: the lists just are not kept */ }
  }

  /** Stars the entry k, or unstars it. */
  toggle(k: ShortlistKey) {
    const s = this.read();
    this.write({ ...s, favourites: toggleFavourite(s.favourites, k) });
    savedChanged();
  }

  /** Notes that the entry k was just added. Does not tell of the change: see useRecent in shortlists.ts for when it shows. */
  noteAdded(k: ShortlistKey) {
    const s = this.read();
    this.write({ ...s, recent: addRecent(s.recent, k) });
  }
}
