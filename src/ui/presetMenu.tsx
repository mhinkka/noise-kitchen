// The Instrument menu, built on DropMenu: quick actions, then the instruments saved in this browser, and the presets
// by module and by category. Also what choosing an instrument is made of, shared with the Add track palette.
import { useMemo } from 'react';
import type { ModType, Patch } from '../core/types';
import { getDef } from '../modules';
import { categoryOrder, sameCategory } from '../core/categories';
import { PRESETS, type Category, type Preset } from '../presets';
import { allCategories } from './categoryStore';
import { moduleTip } from './moduleTip';
import { DropMenu, type MenuEntry, type MenuItem, type MenuSearch, type MenuSub, type TipSource } from './dropMenu';
import { readLibrary, type Saved } from './library';
import { moduleSummary } from '../core/instrumentInfo';
import { allTypes, modLabel, moduleSearch, withHeadings } from './moduleEntries';

/** The Instrument menu's quick actions. */
export type MenuAction = 'manage' | 'new' | 'clear';

/** Name of the category with the instruments saved in this browser. */
const SAVED = 'My instruments';


/** A copy of list sorted alphabetically by name, ignoring case and accents. */
const byName = <T extends { name: string }>(list: T[]) =>
  [...list].sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base', numeric: true }));

/** Whether a name is a placeholder that should not be saved as is. */
export const isUntitled = (n: string) => !n.trim() || n === 'Untitled';

/**
 * An instrument's tooltip: its name, its description (Markdown) if any, and the modules it uses. On a
 * touch screen a long press opens it. desc: an example instrument's description, kept beside it; any
 * other instrument carries its own in the rack.
 */
export function instrumentTip(name: string, patch: Patch, desc?: string): TipSource {
  return { title: desc ?? patch.desc, tipTitle: name, modules: moduleSummary(patch), holdTip: true, markdown: true };
}

/** Takes a chosen instrument and its name. info: an example instrument's description and category, kept beside it. */
export type LoadInstrument = (p: Patch, name: string, info?: { desc?: string; category?: Category }) => void;

/**
 * Menu entries for choosing an instrument, shared by the Instrument menu and the Add track palette. onLoad gets the
 * one chosen; current: the name of the one to mark.
 */
export function instrumentChoices(onLoad: LoadInstrument, current?: string) {
  /**
   * An instrument's entry; its tooltip is its description (Markdown), if any, and the modules it uses (on a touch
   * screen, a long press opens it). info: an
   * example instrument's description and category, kept beside it; your own carry theirs in the rack.
   * prefix keeps the keys of your own apart from example instruments of the same name.
   */
  const inst = (n: string, p: Patch, info?: { desc: string; category: Category }, prefix = ''): MenuItem => ({
    key: prefix + n, label: n, ...instrumentTip(n, p, info?.desc), cur: n === current,
    onSelect: () => onLoad(p, n, info),
  });
  const preset = (p: Preset) => inst(p.name, p.patch, p);
  const mine = (s: Saved) => inst(s.name, s.patch, undefined, 'my:');
  /** Example instruments, then (under their own heading) yours, each list by name; either may be empty. */
  const both = (presets: Preset[], saved: Saved[], key: string): MenuEntry[] => [
    ...byName(presets).map(preset),
    ...(saved.length ? [{ kind: 'head' as const, key: key + ':mine', label: SAVED }, ...byName(saved).map(mine)] : []),
  ];
  /** The instruments in category c, read with cat. */
  const inCat = <T,>(list: T[], cat: (x: T) => string | undefined, c: string) => list.filter(x => { const k = cat(x); return !!k && sameCategory(k, c); });
  /** The sub-menu of the instruments saved in this browser. */
  const saved = (lib: Saved[]): MenuSub => ({
    kind: 'sub', key: SAVED, label: SAVED, sep: true, empty: 'No saved instruments yet. Save one from Instrument properties, or press Ctrl+S.',
    items: byName(lib).map(mine),
  });
  /** Every category with its instruments: built-in, your own, and any that saved instruments carry. */
  const catsOf = (lib: Saved[]) => categoryOrder([...allCategories(), ...lib.flatMap(s => s.patch.category ? [s.patch.category] : [])]);
  /** A sub-menu for each category. Alphabetical, except that Getting started comes first. */
  const categories = (lib: Saved[]): MenuSub[] => catsOf(lib).map(c => ({
    kind: 'sub', key: c, label: c, empty: 'No instrument in this category yet. Choose it in Instrument properties.',
    items: both(inCat(PRESETS, p => p.category, c), inCat(lib, s => s.patch.category, c), 'cat:' + c),
  }));
  /** Finds instruments by name, under the heading of their category; example ones before yours in each, and yours without one last. */
  const search = (lib: Saved[]): MenuSearch => ({
    placeholder: 'Search instruments by name',
    empty: 'No instrument has that in its name.',
    find: q => {
      const has = (x: { name: string }) => x.name.toLowerCase().includes(q.trim().toLowerCase());
      const under = (label: string, found: MenuItem[]): MenuEntry[] =>
        (found.length ? [{ kind: 'head', key: 'qh:' + label, label }, ...found.map(e => ({ ...e, key: `q:${label}:${e.key}` }))] : []);
      return [
        ...catsOf(lib).flatMap(c => under(c, [
          ...byName(inCat(PRESETS, p => p.category, c).filter(has)).map(preset),
          ...byName(inCat(lib, s => s.patch.category, c).filter(has)).map(mine)])),
        ...under(SAVED, byName(lib.filter(s => !s.patch.category && has(s))).map(mine)),
      ];
    },
  });
  /** The sub-menu of all instruments by category. */
  const byCategory = (lib: Saved[]): MenuEntry => ({
    kind: 'sub', key: 'by-category', label: 'Instruments by Category', title: 'Example instruments, and your own, by their musical role. Give your own a category in Instrument properties.',
    items: categories(lib), search: search(lib),
  });
  return { both, saved, categories, search, byCategory };
}

/**
 * The Instrument button and menu; onLoad gets a chosen patch and its name, onAction a quick action.
 * inRack, read each time the menu opens, badges the modules in Instruments by Module the rack holds.
 */
export function InstrumentMenu({ name, patch, onLoad, onAction, inRack }: {
  /** The rack's instrument, whose name, description and modules the menu button's tooltip shows. */
  name: string; patch: Patch;
  onLoad: LoadInstrument;
  onAction(a: MenuAction): void; inRack(): ReadonlyMap<ModType, number>;
}) {
  const { both, saved, byCategory } = instrumentChoices(onLoad, name);
  // The rack's own instrument, as the button's tooltip; worked out again only when the rack changes
  const ownTip = useMemo(() => instrumentTip(name, patch), [name, patch]);
  const entries = (): MenuEntry[] => {
    const counts = inRack(), lib = readLibrary();
    /** A module's entry in Instruments by Module: a sub-menu of the instruments, example and yours, that use it. */
    const byModule = (t: ModType): MenuEntry => {
      const d = getDef(t), n = counts.get(t) ?? 0, uses = (p: Patch) => p.modules.some(m => m.type === t);
      return {
        kind: 'sub', key: t, label: `${d.name} · ${d.full}`, show: modLabel(t), color: d.color, badge: n ? `×${n}` : undefined,
        title: moduleTip(t, n).text, tipTitle: moduleTip(t).title,
        empty: 'No instrument uses this module yet.',
        items: both(PRESETS.filter(p => uses(p.patch)), lib.filter(s => uses(s.patch)), 'mod:' + t),
      };
    };
    return [
      { key: 'manage', label: 'Instrument properties…', title: 'Name, describe and categorise this instrument, see the modules it uses, save it in this browser, share it as a link, export its audio, or import and export it as a file. Ctrl+S saves it at once.', onSelect: () => onAction('manage') },
      { key: 'new', label: 'New empty rack', onSelect: () => onAction('new') },
      { key: 'clear', label: 'Remove all cables', sep: true, onSelect: () => onAction('clear') },
      saved(lib),
      {
        kind: 'sub', key: 'by-module', label: 'Instruments by Module', title: 'Example instruments, and your own, that use a given module',
        // Family by family under headings, as in the Add module panel, and searched the same way
        items: withHeadings(allTypes(), byModule),
        search: moduleSearch(() => byModule),
      },
      byCategory(lib),
    ];
  };
  return (
    <DropMenu label="Instrument" buttonClass="inst" buttonTip={ownTip}
      button={<span className="inst-name">{name}</span>} entries={entries} />
  );
}
