// Categories of instruments, songs and samples: the built-in ones, which hold the examples and cannot be changed, and your
// own, which you add and delete. Pure rules only; ui/categoryStore.ts keeps your own lists.

/** Longest category name, in characters, and the most categories of your own. */
export const MAX_CATEGORY = 40, MAX_OWN_CATEGORIES = 40;

/** Category names compare without regard to case or surrounding spaces. */
const norm = (s: string) => s.trim().toLowerCase();
export const sameCategory = (a: string, b: string) => norm(a) === norm(b);

/** The colour of things without a category. */
const NO_CATEGORY_COLOR = 'hsl(220 6% 60%)';
/** Colours for categories of your own: six hues, each in two shades. No built-in category has one of them. */
const OWN_COLORS = [20, 72, 138, 192, 240, 318].flatMap(h => [`hsl(${h} 60% 70%)`, `hsl(${h} 45% 50%)`]);
/** The colour a name always gets, whatever its case. Two names may share one. */
const ownColor = (name: string) => OWN_COLORS[[...norm(name)].reduce((h, ch) => (h * 31 + ch.codePointAt(0)!) >>> 0, 7) % OWN_COLORS.length];

/** The rules for the categories of one kind of thing. Your own are passed in and returned as plain lists. */
export class CategoryRules {
  /**
   * builtin: the categories that are always there. colors: the colour of each of them. first: the one menus list
   * before the others, if any. max: the most categories of your own.
   */
  constructor(readonly builtin: readonly string[], private readonly colors: Readonly<Record<string, string>>, private readonly first?: string,
    private readonly max = MAX_OWN_CATEGORIES) {}

  /**
   * A category's colour, which is also that of everything in it; grey for no category. One of your own gets its colour
   * from its name, so it is the same in every browser without being stored.
   */
  color(name?: string): string {
    const c = this.tidy(name);
    return c ? this.colors[c] ?? ownColor(c) : NO_CATEGORY_COLOR;
  }

  /** Whether a name is one of the built-in categories. */
  isBuiltin(name: string) { return this.builtin.some(c => sameCategory(c, name)); }

  /** A category read back from a file, link or storage: a trimmed name within its length, or undefined. */
  tidy(x: unknown): string | undefined {
    if (typeof x !== 'string') return undefined;
    const s = x.trim().slice(0, MAX_CATEGORY).trim();
    // A built-in category keeps its own spelling, whatever the case it came in
    return s ? this.builtin.find(c => sameCategory(c, s)) ?? s : undefined;
  }

  /** Your own categories read back from storage: tidy names, each once, none built-in, no more than fit. */
  tidyOwn(x: unknown): string[] {
    const out: string[] = [];
    for (const v of Array.isArray(x) ? x : []) {
      const c = this.tidy(v);
      if (c && !this.isBuiltin(c) && !out.some(o => sameCategory(o, c)) && out.length < this.max) out.push(c);
    }
    return out;
  }

  /** Adds a category of your own: the new list, or why it cannot be added. */
  add(own: readonly string[], name: string): { list: string[] } | { error: string } {
    const c = this.tidy(name);
    if (!c) return { error: 'Give the category a name.' };
    if (this.isBuiltin(c) || own.some(o => sameCategory(o, c))) return { error: `There is already a category “${c}”.` };
    if (own.length >= this.max) return { error: `You can have up to ${this.max} categories of your own.` };
    return { list: [...own, c] };
  }

  /** Gives a category of your own another name, in its place: the new list, or why it cannot have it. */
  rename(own: readonly string[], from: string, to: string): { list: string[]; name: string } | { error: string } {
    const r = this.add(this.remove(own, from), to);
    if ('error' in r) return r;
    const name = r.list[r.list.length - 1];
    return { name, list: own.map(o => (sameCategory(o, from) ? name : o)) };
  }

  /** Your categories without one; built-in ones are never in the list, so they cannot be deleted. */
  remove(own: readonly string[], name: string) { return own.filter(o => !sameCategory(o, name)); }

  /** Categories in menu order: the first one, then the rest alphabetically. Each appears once. */
  order(cats: Iterable<string>): string[] {
    const seen: string[] = [];
    for (const c of cats) if (!seen.some(s => sameCategory(s, c))) seen.push(c);
    const { first } = this, leads = (c: string) => first !== undefined && sameCategory(c, first);
    return [...seen.filter(leads), ...seen.filter(c => !leads(c)).sort((a, b) => a.localeCompare(b))];
  }
}

/** The built-in categories of instruments, in the example instruments' order. */
export const CATEGORIES = ['Getting started', 'Bass', 'Leads', 'Keys & plucks', 'Pads & strings', 'Brass & wind', 'Drums & percussion',
  'Sequences & arpeggios', 'Bands & grooves', 'Generative', 'Effects & textures'] as const;
export type Category = typeof CATEGORIES[number];
/** Each one's colour, which its instruments have too. */
const INSTRUMENT_COLORS: Record<Category, string> = {
  'Getting started': 'hsl(88 60% 58%)', Bass: 'hsl(225 85% 72%)', Leads: 'hsl(355 82% 68%)', 'Keys & plucks': 'hsl(32 92% 60%)',
  'Pads & strings': 'hsl(265 75% 76%)', 'Brass & wind': 'hsl(50 80% 56%)', 'Drums & percussion': 'hsl(325 75% 70%)',
  'Sequences & arpeggios': 'hsl(185 65% 52%)', 'Bands & grooves': 'hsl(18 48% 60%)', Generative: 'hsl(155 60% 50%)',
  'Effects & textures': 'hsl(205 45% 74%)',
};
/** The rules for instruments' categories. */
export const instrumentCategories = new CategoryRules(CATEGORIES, INSTRUMENT_COLORS, CATEGORIES[0]);
/** An instrument's category read back, or undefined. */
export const tidyCategory = (x: unknown) => instrumentCategories.tidy(x);

/** The built-in categories of songs. */
export const SONG_CATEGORIES = ['Ambient', 'Classical', 'Electronic', 'Folk & traditional', 'Jazz & blues', 'Pop & rock'] as const;
export type SongCategory = typeof SONG_CATEGORIES[number];
/** Each one's colour, which its songs have too. */
const SONG_COLORS: Record<SongCategory, string> = {
  Ambient: 'hsl(172 55% 50%)', Classical: 'hsl(42 85% 60%)', Electronic: 'hsl(278 70% 69%)',
  'Folk & traditional': 'hsl(105 48% 54%)', 'Jazz & blues': 'hsl(212 85% 64%)', 'Pop & rock': 'hsl(350 80% 65%)',
};
/** The rules for songs' categories. */
export const songCategories = new CategoryRules(SONG_CATEGORIES, SONG_COLORS);
/** A song's category read back, or undefined. */
export const tidySongCategory = (x: unknown) => songCategories.tidy(x);

/** The rules for samples' categories: only your own, and many, as every tracker module opened makes one. */
export const sampleCategories = new CategoryRules([], {}, undefined, 500);

/** Where samples stand in lists: in their categories, with the app's own in one more, which nothing can be put in. */
class SampleShelves {
  /** The name of the one with the app's own samples. */
  readonly builtin = 'Built in';
  readonly rules = new CategoryRules([this.builtin], { [this.builtin]: 'hsl(42 88% 57%)' });

  /** The category a sample is listed in, or undefined. */
  categoryOf(s: { builtin: boolean; category?: string }) { return s.builtin ? this.builtin : s.category; }
  /** The same in words. */
  nameOf(s: { builtin: boolean; category?: string }) { return this.categoryOf(s) ?? 'No category'; }
  /** A sample's colour: that of its category. */
  color(s: { builtin: boolean; category?: string }) { return s.builtin ? this.rules.color(this.builtin) : sampleCategories.color(s.category); }
}
/** The one of them. */
export const sampleShelves = new SampleShelves();
