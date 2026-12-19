// Instrument categories: the built-in ones, which hold the example instruments and cannot be changed,
// and your own, which you add and delete. Pure rules only; ui/categoryStore.ts keeps your own list.

/** The built-in categories, in the example instruments' order. */
export const CATEGORIES = ['Getting started', 'Bass', 'Leads', 'Keys & plucks', 'Pads & strings', 'Brass & wind', 'Drums & percussion',
  'Sequences & arpeggios', 'Bands & grooves', 'Generative', 'Effects & textures'] as const;
export type Category = typeof CATEGORIES[number];

/** Longest category name, in characters, and the most categories of your own. */
export const MAX_CATEGORY = 40, MAX_OWN_CATEGORIES = 40;

/** Category names compare without regard to case or surrounding spaces. */
const norm = (s: string) => s.trim().toLowerCase();
export const sameCategory = (a: string, b: string) => norm(a) === norm(b);

/** Whether a name is one of the built-in categories. */
export const isBuiltinCategory = (name: string) => CATEGORIES.some(c => sameCategory(c, name));

/** A category read back from a file, link or storage: a trimmed name within its length, or undefined. */
export function tidyCategory(x: unknown): string | undefined {
  if (typeof x !== 'string') return undefined;
  const s = x.trim().slice(0, MAX_CATEGORY).trim();
  // A built-in category keeps its own spelling, whatever the case it came in
  return s ? CATEGORIES.find(c => sameCategory(c, s)) ?? s : undefined;
}

/** Your own categories read back from storage: tidy names, each once, none built-in, at most MAX_OWN_CATEGORIES. */
export function tidyOwnCategories(x: unknown): string[] {
  const out: string[] = [];
  for (const v of Array.isArray(x) ? x : []) {
    const c = tidyCategory(v);
    if (c && !isBuiltinCategory(c) && !out.some(o => sameCategory(o, c)) && out.length < MAX_OWN_CATEGORIES) out.push(c);
  }
  return out;
}

/** Adds a category of your own: the new list, or why it cannot be added. */
export function addOwnCategory(own: readonly string[], name: string): { list: string[] } | { error: string } {
  const c = tidyCategory(name);
  if (!c) return { error: 'Give the category a name.' };
  if (isBuiltinCategory(c) || own.some(o => sameCategory(o, c))) return { error: `There is already a category “${c}”.` };
  if (own.length >= MAX_OWN_CATEGORIES) return { error: `You can have up to ${MAX_OWN_CATEGORIES} categories of your own.` };
  return { list: [...own, c] };
}

/** Your categories without one; built-in ones are never in the list, so they cannot be deleted. */
export const removeOwnCategory = (own: readonly string[], name: string) => own.filter(o => !sameCategory(o, name));

/** Categories in menu order: Getting started first, then the rest alphabetically. Each appears once. */
export function categoryOrder(cats: Iterable<string>): string[] {
  const seen: string[] = [];
  for (const c of cats) if (!seen.some(s => sameCategory(s, c))) seen.push(c);
  const first = seen.filter(c => sameCategory(c, CATEGORIES[0]));
  return [...first, ...seen.filter(c => !sameCategory(c, CATEGORIES[0])).sort((a, b) => a.localeCompare(b))];
}
