// Your own instrument categories, kept in this browser. Deleting one also takes it off the instruments
// saved in this browser, which then have no category.
import { addOwnCategory, CATEGORIES, removeOwnCategory, sameCategory, tidyOwnCategories } from '../core/categories';
import { readLibrary, writeLibrary } from './library';

const KEY = 'modsynth.categories.v1';

/** Your own categories, in the order you added them. */
export function readOwnCategories(): string[] {
  try { return tidyOwnCategories(JSON.parse(localStorage.getItem(KEY) || '[]')); } catch { return []; }
}

const write = (list: string[]) => { try { localStorage.setItem(KEY, JSON.stringify(list)); return true; } catch { return false; } };

/** Every category to choose from: the built-in ones, then your own. */
export const allCategories = (): string[] => [...CATEGORIES, ...readOwnCategories()];

/** Adds a category of your own: its name as stored, or why it could not be added. */
export function createCategory(name: string): { name: string } | { error: string } {
  const r = addOwnCategory(readOwnCategories(), name);
  if ('error' in r) return r;
  if (!write(r.list)) return { error: 'This browser would not let the page store data.' };
  return { name: r.list[r.list.length - 1] };
}

/** How many instruments saved in this browser are in a category. */
export const savedInCategory = (name: string) => readLibrary().filter(s => s.patch.category && sameCategory(s.patch.category, name)).length;

/** Deletes a category of your own, and takes it off the saved instruments in it. */
export function deleteCategory(name: string) {
  write(removeOwnCategory(readOwnCategories(), name));
  const lib = readLibrary();
  if (lib.some(s => s.patch.category && sameCategory(s.patch.category, name))) {
    writeLibrary(lib.map(s => {
      if (!s.patch.category || !sameCategory(s.patch.category, name)) return s;
      const { category: _gone, ...patch } = s.patch;
      return { ...s, patch };
    }));
  }
}
