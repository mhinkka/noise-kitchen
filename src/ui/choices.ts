// Menu entries for choosing among named things that come with the app or are saved in this browser, such as instruments
// and songs: by category, your own alone, and by searching for a name. Each thing has the colour of its
// category.
import { sameCategory, type CategoryRules } from '../core/categories';
import type { MenuEntry, MenuItem, MenuSearch, MenuSub } from './menuLists';

/** One thing to choose. mine: saved by the user, rather than an example. matches: whether a search finds it by something other than its name. entry makes its menu entry, whose key is unique among them. */
export interface Choice<T> { name: string; category?: string; mine?: boolean; value: T; matches?(text: string): boolean; entry(): MenuItem }

/** What the lists say. saved: the heading over the user's own; savedColor: the colour of the bar beside their sub-menu, if it has one; none: shown while there are none of those. */
export interface ChoiceWords { saved: string; savedColor?: string; none: string; placeholder: string; noMatch: string; emptyCategory: string }

/** A list sorted alphabetically by name, ignoring case and accents. */
const byName = <T extends { name: string }>(list: readonly T[]) =>
  [...list].sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base', numeric: true }));

/** The things to choose from, and the menu entries made of them. */
export class Choices<T> {
  constructor(private readonly list: readonly Choice<T>[], private readonly rules: CategoryRules, private readonly words: ChoiceWords) {}

  /** Only those that pass a test. */
  where(test: (c: Choice<T>) => boolean) { return new Choices(this.list.filter(test), this.rules, this.words); }

  /** The entries of the examples, or of the user's own, by name. */
  private items(mine: boolean): MenuItem[] {
    return byName(this.list.filter(c => !!c.mine === mine)).map(c => this.entryOf(c));
  }

  /** One thing's entry, in the colour of its category. */
  entryOf(c: Choice<T>): MenuItem { return { color: this.rules.color(c.category), ...c.entry() }; }

  /** Their entries: the examples, then, under a heading, the user's own. key keeps the heading's key apart. */
  entries(key: string): MenuEntry[] {
    const mine = this.items(true);
    return [...this.items(false), ...(mine.length ? [{ kind: 'head' as const, key: key + ':mine', label: this.words.saved }, ...mine] : [])];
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

  /** Finds things by name (or by what else they match), under the heading of their category: examples before the user's own in each, and those without a category last. */
  search(): MenuSearch {
    const under = (label: string, some: Choices<T>, category?: string): MenuEntry[] => {
      const items = [...some.items(false), ...some.items(true)];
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
