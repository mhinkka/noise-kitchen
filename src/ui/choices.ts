// Menu entries for choosing among named things that come with the app or are saved in this browser, such as instruments
// and songs: by category, your own alone, and by searching for a name. Each thing has the colour of its
// category.
import { sameCategory, type CategoryRules } from '../core/categories';
import type { MenuEntry, MenuItem, MenuSearch, MenuSub } from './menuLists';

/** One thing to choose. mine: saved by the user, rather than an example. matches: whether a search finds it by something other than its name. entry makes its menu entry, whose key is unique among them. */
export interface Choice<T> { name: string; category?: string; mine?: boolean; value: T; matches?(text: string): boolean; entry(): MenuItem }

/** What the lists say. example: the word after an example that has the same name as one of the user's own, without which such names are left alone; saved: the heading over the user's own; examples: the heading over the examples where they come after those, which puts the user's own first in every list; savedColor: the colour of the bar beside their sub-menu, if it has one; none: shown while there are none of those. */
export interface ChoiceWords { example?: string; saved: string; examples?: string; savedColor?: string; none: string; placeholder: string; noMatch: string; emptyCategory: string }

/** A list sorted alphabetically by name, ignoring case and accents. */
const byName = <T extends { name: string }>(list: readonly T[]) =>
  [...list].sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base', numeric: true }));

/** A name as it is compared with others. */
const nameKey = (name: string) => name.trim().toLowerCase();

/** The things to choose from, and the menu entries made of them. */
export class Choices<T> {
  /** The names that both an example and one of the user's own have: their entries say which is which. */
  private readonly shared: ReadonlySet<string>;

  constructor(private readonly list: readonly Choice<T>[], private readonly rules: CategoryRules, private readonly words: ChoiceWords, shared?: ReadonlySet<string>) {
    const names = (mine: boolean) => list.filter(c => !!c.mine === mine).map(c => nameKey(c.name)), own = new Set(names(true));
    this.shared = shared ?? new Set(names(false).filter(n => own.has(n)));
  }

  /** Only those that pass a test. */
  where(test: (c: Choice<T>) => boolean) { return new Choices(this.list.filter(test), this.rules, this.words, this.shared); }

  /** The entries of the examples, or of the user's own, by name. */
  private items(mine: boolean): MenuItem[] {
    return byName(this.list.filter(c => !!c.mine === mine)).map(c => this.entryOf(c));
  }

  /** One thing's entry, in the colour of its category. */
  entryOf(c: Choice<T>): MenuItem {
    const e = c.entry(), which = this.words.example && this.shared.has(nameKey(c.name)) ? (c.mine ? 'yours' : this.words.example) : undefined;
    return { color: this.rules.color(c.category), ...e, badge: [which, e.badge].filter(Boolean).join(' ') || undefined };
  }

  /** Their entries: the examples and the user's own, each under a heading where there are both, but for the examples where they come first. key keeps the keys of the headings apart. */
  entries(key: string): MenuEntry[] {
    const mine = this.items(true), examples = this.items(false), { examples: over } = this.words;
    if (over && mine.length) return [{ kind: 'head', key: key + ':mine', label: this.words.saved, startsOpen: true }, ...mine, ...(examples.length ? [{ kind: 'head' as const, key: key + ':examples', label: over, startsOpen: true }, ...examples] : [])];
    return [...examples, ...(mine.length ? [{ kind: 'head' as const, key: key + ':mine', label: this.words.saved, startsOpen: true }, ...mine] : [])];
  }

  /** The sub-menu of the user's own. */
  saved(): MenuSub {
    return { kind: 'sub', key: this.words.saved, label: this.words.saved, color: this.words.savedColor, sep: true, empty: this.words.none, items: this.items(true) };
  }

  private within(category: string) { return this.where(c => !!c.category && sameCategory(c.category, category)); }
  /** The categories in menu order: those given, and any that the things carry. */
  private order(also: readonly string[]) { return this.rules.order([...also, ...this.list.flatMap(c => c.category ?? [])]); }

  /** A sub-menu for each category in use, and for each of `also` even when nothing is in it. */
  categories(also: readonly string[] = []): MenuSub[] {
    return this.order(also).map(c => ({ kind: 'sub', key: c, label: c, color: this.rules.color(c), empty: this.words.emptyCategory, items: this.within(c).entries('cat:' + c) }));
  }

  /** Finds things by name (or by what else they match), under the heading of their category, in each the examples and the user's own in the same order as in the lists, and those without a category last. */
  search(): MenuSearch {
    const under = (label: string, some: Choices<T>, category?: string): MenuEntry[] => {
      const first = !!this.words.examples, items = [...some.items(first), ...some.items(!first)];
      return items.length ? [{ kind: 'head', key: 'qh:' + label, label, color: category && this.rules.color(category) }, ...items.map(e => ({ ...e, key: `q:${label}:${e.key}` }))] : [];
    };
    return {
      placeholder: this.words.placeholder,
      empty: this.words.noMatch,
      find: q => {
        const text = q.trim().toLowerCase(), found = this.where(c => c.name.toLowerCase().includes(text) || !!c.matches?.(text));
        return [...found.order([]).flatMap(c => under(c, found.within(c), c)), ...under(this.words.saved, found.where(c => !c.category))];
      },
    };
  }
}
