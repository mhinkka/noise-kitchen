// The menus for choosing instruments and modules, built on DropMenu: the Instrument menu (quick actions, then the
// instruments saved in this browser, and the presets by module and by category), the Add track menu and the Add module menu.
import { useMemo } from 'react';
import { groupColor, groupTypes, MODULE_GROUPS, SUB_GROUP } from '../core/moduleGroups';
import { searchModules } from '../core/moduleSearch';
import { moduleCount } from '../core/subLibraryFile';
import type { ModType, ModuleState, Patch } from '../core/types';
import { getDef, moduleOrder } from '../modules';
import { categoryOrder, sameCategory } from '../core/categories';
import { PRESETS, type Category, type Preset } from '../presets';
import { allCategories } from './categoryStore';
import { moduleTip } from './moduleTip';
import { DropMenu, type MenuEntry, type MenuItem, type MenuSearch, type MenuStar, type TipSource } from './dropMenu';
import { readLibrary, type Saved } from './library';
import { moduleSummary } from '../core/instrumentInfo';
import { readInstalled } from './subLibraries';
import { freshSub, readSubs, type SavedSub } from './subLibrary';
import { noteAdded, readShortlists, toggleFavouriteEntry } from './moduleFavouriteStore';
import { libSubKey, mySubKey, parseKey, type ShortlistKey } from '../core/moduleFavourites';

/** The Instrument menu's quick actions. */
export type MenuAction = 'manage' | 'new' | 'clear';

/** Name of the category with the instruments saved in this browser. */
const SAVED = 'My instruments';


/** A copy of list sorted alphabetically by name, ignoring case and accents. */
const byName = <T extends { name: string }>(list: T[]) =>
  [...list].sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base', numeric: true }));

/** Every module type that can be added, family by family; registered modules after the built-in ones of their family. */
const allTypes = () => groupTypes([...MODULE_GROUPS.flatMap(g => g.types), ...moduleOrder().filter(t => t.startsWith('lib:'))]).flatMap(x => x.types);

/** Module entries under a heading per family; families with no entry in types are left out. */
const withHeadings = (types: ModType[], entry: (t: ModType) => MenuEntry): MenuEntry[] =>
  groupTypes(types).flatMap(({ group, types: members }): MenuEntry[] => [
    { kind: 'head', key: group.id, label: group.label, color: groupColor(group) },
    ...members.map(entry),
  ]);

/**
 * The module search shared by the module menus: modules matching the query, best first, under their
 * family headings. entries is called once per search and gives the function that makes each module's
 * entry, so it can read fresh data; more adds further results after the modules.
 */
const moduleSearch = (entries: () => (t: ModType) => MenuEntry, more: (q: string) => MenuEntry[] = () => []): MenuSearch => ({
  placeholder: 'Search: filter, drum, reverb…',
  find: q => [...withHeadings(searchModules(q), entries()), ...more(q)],
  empty: 'No module matches. Try what it does, such as “echo” or “keyboard”.',
});

/** A module's menu label: its name in bold, then its full name. */
const modLabel = (t: ModType) => { const d = getDef(t); return <><b className="pm-mod">{d.name}</b> {d.full}</>; };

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
 * Menu entries for choosing an instrument, shared by the Instrument menu and the Add track menu. onLoad gets the
 * one chosen; current: the name of the one to mark.
 */
function instrumentChoices(onLoad: LoadInstrument, current?: string) {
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
  const saved = (lib: Saved[]): MenuEntry => ({
    kind: 'sub', key: SAVED, label: SAVED, sep: true, empty: 'No saved instruments yet. Save one from Instrument properties, or press Ctrl+S.',
    items: byName(lib).map(mine),
  });
  /** The sub-menu of all instruments by category. */
  const byCategory = (lib: Saved[]): MenuEntry => {
    /** Every category with its instruments: built-in, your own, and any that saved instruments carry. */
    const cats = categoryOrder([...allCategories(), ...lib.flatMap(s => s.patch.category ? [s.patch.category] : [])]);
    return {
      kind: 'sub', key: 'by-category', label: 'Instruments by Category', title: 'Example instruments, and your own, by their musical role. Give your own a category in Instrument properties.',
      // Alphabetical, except that Getting started comes first; searched by instrument name
      items: cats.map((c): MenuEntry => ({
        kind: 'sub', key: c, label: c, empty: 'No instrument in this category yet. Choose it in Instrument properties.',
        items: both(inCat(PRESETS, p => p.category, c), inCat(lib, s => s.patch.category, c), 'cat:' + c),
      })),
      search: {
        placeholder: 'Search instruments by name',
        empty: 'No instrument has that in its name.',
        // Matching instruments, under the heading of their category; example ones before yours in each
        find: q => {
          const has = (n: string) => n.toLowerCase().includes(q.trim().toLowerCase());
          return cats.flatMap((c): MenuEntry[] => {
            const found = [...byName(inCat(PRESETS, p => p.category, c).filter(p => has(p.name))).map(preset),
              ...byName(inCat(lib, s => s.patch.category, c).filter(s => has(s.name))).map(mine)]
              .map(e => ({ ...e, key: `q:${c}:${e.key}` }));
            return found.length ? [{ kind: 'head', key: 'qh:' + c, label: c }, ...found] : [];
          });
        },
      },
    };
  };
  return { both, saved, byCategory };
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
        // Family by family under headings, as in the Add module menu, and searched the same way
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

/** The Add track button and menu: a track starts with an empty rack, or a copy of an instrument. */
export function AddTrackMenu({ onAdd }: { onAdd: LoadInstrument }) {
  const { saved, byCategory } = instrumentChoices(onAdd);
  const entries = (): MenuEntry[] => {
    const lib = readLibrary();
    return [
      { key: 'new', label: 'Empty rack', sep: true, onSelect: () => onAdd({ modules: [], cables: [] }, '') },
      byCategory(lib),
      { ...saved(lib), sep: false } as MenuEntry,
    ];
  };
  return <DropMenu label="Add track" title="Add a track with an instrument of its own" button="+ Add track" entries={entries} />;
}

/**
 * The Add module button and menu: every module with its full name, and a search box that finds
 * modules by name or by what they do. A badge shows how many of each module the rack holds already.
 * onAdd gets the chosen type; inRack is read each time the menu opens or the search changes.
 */
export function AddModuleMenu({ onAdd, onAddSub, onLibraries, inRack }: {
  onAdd(t: ModType): void;
  /** Opens the Libraries dialog. */
  onLibraries(): void;
  /** Adds a copy of a saved sub-patch (see subLibrary.ts). */
  onAddSub(m: ModuleState): void;
  inRack(): ReadonlyMap<ModType, number>;
}) {
  /** A star that makes the entry with shortlist key k a favourite, or stops it being one. */
  const star = (k: ShortlistKey, name: string): MenuStar => {
    const on = readShortlists().favourites.includes(k);
    return { on, label: on ? `Remove ${name} from favourites` : `Add ${name} to favourites`, toggle: () => toggleFavouriteEntry(k) };
  };
  /** A module's entry; prefix keeps the keys of its copies under Favourites and Recently added apart. */
  const item = (counts: ReadonlyMap<ModType, number>, prefix = '') => (t: ModType): MenuItem => {
    const d = getDef(t), n = counts.get(t) ?? 0;
    return {
      key: prefix + t, label: modLabel(t), color: d.color, onSelect: () => { noteAdded(t); onAdd(t); },
      badge: n ? `×${n}` : undefined, star: star(t, d.name),
      title: moduleTip(t, n).text, tipTitle: moduleTip(t).title,
    };
  };
  /** A saved sub-patch's entry. k: its shortlist key; key: its menu key; about: where it comes from, for its tooltip. */
  const subItem = (k: ShortlistKey, key: string, s: { name: string; module: ModuleState }, about: string): MenuItem => ({
    key, label: <><b className="pm-mod">{s.name}</b> {moduleCount(s.module)}</>,
    color: getDef('sub').color, onSelect: () => { noteAdded(k); onAddSub(freshSub(s)); }, star: star(k, s.name),
    title: `${about}.`, modules: moduleSummary(s.module.sub!.patch), tipTitle: `${s.name} · sub-patch`,
  });
  const mine = (s: SavedSub) => `Your sub-patch, saved ${s.saved.slice(0, 10)}`;
  const fromLib = (library: string) => `From the library “${library}”`;
  /**
   * Sub-patches under a heading; only those whose name (or the heading) contains q when searching.
   * key keeps menu keys apart; entry makes each one's menu entry.
   */
  const subsUnder = <S extends { name: string }>(key: string, heading: string, list: S[], entry: (s: S) => MenuItem, q: string): MenuEntry[] => {
    const query = q.trim().toLowerCase();
    const shown = heading.toLowerCase().includes(query) ? list : list.filter(s => s.name.toLowerCase().includes(query));
    if (!shown.length) return [];
    return [{ kind: 'head', key, label: heading, color: groupColor(SUB_GROUP) }, ...shown.map(entry)];
  };
  /** My sub-patches, then each installed library under its own name, after the module families. */
  const subs = (q = ''): MenuEntry[] => [
    ...subsUnder(SUB_GROUP.id, SUB_GROUP.label, readSubs(), s => subItem(mySubKey(s.name), `${SUB_GROUP.id}:${s.name}`, s, mine(s)), q),
    ...readInstalled().flatMap(l => subsUnder('lib:' + l.name, l.name, l.subs,
      s => subItem(libSubKey(l.name, s.name), `lib:${l.name}:${s.name}`, s, fromLib(l.name)), q)),
  ];
  /** The entry for a favourite or recent shortlist key k, under prefix; null if what it names is gone. */
  const shortEntry = (counts: ReadonlyMap<ModType, number>, prefix: string) => (k: ShortlistKey): MenuItem | null => {
    const t = parseKey(k);
    if (!t) return null;
    if (t.kind === 'type') return item(counts, prefix)(t.type);
    if (t.kind === 'sub') { const s = readSubs().find(x => x.name === t.name); return s ? subItem(k, prefix + k, s, mine(s)) : null; }
    const s = readInstalled().find(l => l.name === t.library)?.subs.find(x => x.name === t.name);
    return s ? subItem(k, prefix + k, s, fromLib(t.library)) : null;
  };
  const manage: MenuItem = {
    key: 'libraries', label: 'Libraries…', onSelect: onLibraries, sep: true,
    title: 'Install a library of sub-patches or of modules written as code, or make a file of your sub-patches to share.',
  };
  /** Favourites, then recent additions that are not favourites, each under a heading, before the families. */
  const shortlists = (counts: ReadonlyMap<ModType, number>): MenuEntry[] => {
    const { favourites, recent } = readShortlists();
    const favs = favourites.map(shortEntry(counts, 'fav:')).filter((e): e is MenuItem => !!e);
    const recents = recent.filter(k => !favourites.includes(k)).map(shortEntry(counts, 'rec:')).filter((e): e is MenuItem => !!e);
    return [
      ...(favs.length ? [{ kind: 'head' as const, key: 'fav', label: 'Favourites' }, ...favs] : []),
      ...(recents.length ? [{ kind: 'head' as const, key: 'rec', label: 'Recently added' }, ...recents] : []),
    ];
  };
  // Favourites and recent ones first; then family by family under headings; search results keep their headings too, best match first
  const all = () => { const counts = inRack(); return [...shortlists(counts), ...withHeadings(allTypes(), item(counts)), ...subs(), manage]; };
  const search = moduleSearch(() => item(inRack()), subs);
  return <DropMenu label="Add module" title="Add a module to the end of the rack" button="+ Add module"
    entries={all} search={search} />;
}
