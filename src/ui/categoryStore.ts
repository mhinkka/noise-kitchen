// Your own categories of instruments and of songs, kept in this browser. Deleting one also takes it off the things
// saved in this browser, which then have no category.
import { instrumentCategories, sameCategory, songCategories, type CategoryRules } from '../core/categories';
import { instrumentStore } from './library';
import { savedChanged } from './savedChanges';
import type { SavedStore } from './savedStore';
import { savedSongs } from './songLibrary';

/** What choosing a category needs of a store of them (ui/categoryPicker.tsx). Without delete, none can be deleted there. */
export interface PickableCategories {
  readonly rules: CategoryRules;
  /** What is in the categories, such as "instrument". */
  readonly noun: string;
  /** Your own categories. */
  own(): string[];
  /** Adds a category of your own: its name as stored, or why it could not be added. */
  create(name: string): { name: string } | { error: string };
  /** How many of the things in this browser are in a category. */
  count(name: string): number;
  delete?(name: string): void;
}

/** A list of your own categories, by its rules. */
export class OwnCategories {
  /** key: the storage key of the list. */
  constructor(private readonly key: string, readonly rules: CategoryRules) {}

  /** Your own categories, in the order you added them. */
  own(): string[] {
    try { return this.rules.tidyOwn(JSON.parse(localStorage.getItem(this.key) || '[]')); } catch { return []; }
  }

  /** Every category to choose from: the built-in ones, then your own. */
  all(): string[] { return [...this.rules.builtin, ...this.own()]; }

  /** Stores the list; false if the browser would not. */
  protected write(list: string[]) {
    try { localStorage.setItem(this.key, JSON.stringify(list)); } catch { return false; }
    savedChanged();
    return true;
  }

  /** Adds a category of your own: its name as stored, or why it could not be added. */
  create(name: string): { name: string } | { error: string } {
    const r = this.rules.add(this.own(), name);
    if ('error' in r) return r;
    if (!this.write(r.list)) return { error: 'This browser would not let the page store data.' };
    return { name: r.list[r.list.length - 1] };
  }
}

/** The categories of one kind of saved thing: your own list, and the saved things that are in them. */
export class CategoryStore<T extends { category?: string }> extends OwnCategories implements PickableCategories {
  /** noun: what is in the categories, such as "instrument"; saved: those kept in this browser. */
  constructor(key: string, rules: CategoryRules, readonly noun: string, private readonly saved: SavedStore<T>) { super(key, rules); }

  /** How many of the things saved in this browser are in a category. */
  count(name: string) { return this.saved.read().filter(s => s.value.category && sameCategory(s.value.category, name)).length; }

  /** Deletes a category of your own, and takes it off the saved things in it. */
  delete(name: string) {
    this.write(this.rules.remove(this.own(), name));
    if (!this.count(name)) return;
    this.saved.update(x => {
      if (!x.category || !sameCategory(x.category, name)) return x;
      const { category: _gone, ...rest } = x;
      return rest as T;
    });
  }
}

/** Instruments' categories. */
export const instrumentCategoryStore = new CategoryStore('modsynth.categories.v1', instrumentCategories, 'instrument', instrumentStore);
/** Songs' categories. */
export const songCategoryStore = new CategoryStore('modsynth.songcategories.v1', songCategories, 'song', savedSongs);
