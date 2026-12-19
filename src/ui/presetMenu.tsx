// The toolbar's two dropdowns, both built on DropMenu: the Instrument menu (quick actions, then the
// instruments saved in this browser, and the presets by module and by category) and the Add module menu.
import { groupColor, groupTypes, MODULE_GROUPS, SUB_GROUP } from '../core/moduleGroups';
import { defOf } from '../core/subpatch';
import { searchModules } from '../core/moduleSearch';
import { moduleCount } from '../core/subLibraryFile';
import type { ModType, ModuleState, Patch } from '../core/types';
import { getDef, getSpec, moduleOrder } from '../modules';
import { CATEGORIES, PRESETS } from '../presets';
import { DropMenu, type MenuEntry, type MenuItem, type MenuSearch } from './dropMenu';
import { readLibrary } from './library';
import { readInstalled } from './subLibraries';
import { freshSub, readSubs } from './subLibrary';
import { noteAdded, readShortlists, toggleFavouriteType } from './moduleFavouriteStore';

/** The Instrument menu's quick actions. */
export type MenuAction = 'save' | 'manage' | 'share' | 'export' | 'new' | 'clear';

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
 * The Instrument button and menu; onLoad gets a chosen patch and its name, onAction a quick action.
 * inRack, read each time the menu opens, badges the modules in Instruments by Module the rack holds.
 */
export function InstrumentMenu({ name, onLoad, onAction, inRack }: {
  name: string; onLoad(p: Patch, name: string): void; onAction(a: MenuAction): void; inRack(): ReadonlyMap<ModType, number>;
}) {
  const inst = (n: string, patch: Patch, desc?: string): MenuItem =>
    ({ key: n, label: n, title: desc, cur: n === name, onSelect: () => onLoad(patch, n) });
  const entries = (): MenuEntry[] => { const counts = inRack();
  /** A module's entry in Instruments by Module: a sub-menu of the presets that use it. */
  const byModule = (t: ModType): MenuEntry => {
    const d = getDef(t), n = counts.get(t) ?? 0;
    return {
      kind: 'sub', key: t, label: `${d.name} · ${d.full}`, show: modLabel(t), color: d.color, badge: n ? `×${n}` : undefined,
      title: getSpec(t).doc.purpose + (n ? ` In the rack: ${n}.` : ''), tipTitle: `${d.name} · ${d.full}`,
      empty: 'No example instrument uses this module yet.',
      items: byName(PRESETS.filter(p => p.patch.modules.some(m => m.type === t))).map(p => inst(p.name, p.patch, p.desc)),
    };
  };
  return [
    { key: 'save', label: isUntitled(name) ? 'Save…' : `Save “${name}”`, hint: 'Ctrl+S', onSelect: () => onAction('save') },
    { key: 'manage', label: 'Save as, import, export…', onSelect: () => onAction('manage') },
    { key: 'share', label: 'Share as a link…', title: 'A link that opens this rack, with its cables and settings, for anyone you send it to. Samples you loaded yourself are not included: export a file for those.', onSelect: () => onAction('share') },
    { key: 'export', label: 'Export audio…', title: 'Renders the rack to an audio file, faster than real time, without playing it.', onSelect: () => onAction('export') },
    { key: 'new', label: 'New empty rack', onSelect: () => onAction('new') },
    { key: 'clear', label: 'Remove all cables', sep: true, onSelect: () => onAction('clear') },
    {
      kind: 'sub', key: SAVED, label: SAVED, sep: true, empty: 'No saved instruments yet. Use Save at the top of this menu.',
      items: byName(readLibrary()).map(s => inst(s.name, s.patch)),
    },
    {
      kind: 'sub', key: 'by-module', label: 'Instruments by Module', title: 'Example instruments that use a given module',
      // Family by family under headings, as in the Add module menu, and searched the same way
      items: withHeadings(allTypes(), byModule),
      search: moduleSearch(() => byModule),
    },
    {
      kind: 'sub', key: 'by-category', label: 'Instruments by Category', title: 'Example instruments by their musical role',
      // Alphabetical, except that Getting started comes first
      items: [CATEGORIES[0], ...byName(CATEGORIES.slice(1).map(c => ({ name: c }))).map(c => c.name)].map((c): MenuEntry => ({
        kind: 'sub', key: c, label: c, items: byName(PRESETS.filter(p => p.category === c)).map(p => inst(p.name, p.patch, p.desc)),
      })),
    },
 ]; };
  return (
    <DropMenu label="Instrument" buttonClass="inst" title="Load a preset or saved instrument, save, import or export"
      button={<span className="inst-name">{name}</span>} entries={entries} />
  );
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
  const add = (t: ModType) => { noteAdded(t); onAdd(t); };
  /** A module's entry; prefix keeps the keys of its copies under Favourites and Recently added apart. */
  const item = (counts: ReadonlyMap<ModType, number>, prefix = '') => (t: ModType): MenuItem => {
    const d = getDef(t), n = counts.get(t) ?? 0, fav = readShortlists().favourites.includes(t);
    return {
      key: prefix + t, label: modLabel(t), color: d.color, onSelect: () => add(t),
      badge: n ? `×${n}` : undefined,
      star: { on: fav, label: fav ? `Remove ${d.name} from favourites` : `Add ${d.name} to favourites`, toggle: () => toggleFavouriteType(t) },
      title: getSpec(t).doc.purpose + (n ? ` In the rack: ${n}.` : ''), tipTitle: `${d.name} · ${d.full}`,
    };
  };
  /**
   * Sub-patches under a heading; only those whose name (or the heading) contains q when searching.
   * key keeps menu keys apart; about says where each one comes from, for its tooltip.
   */
  const subsUnder = <S extends { name: string; module: ModuleState }>(key: string, heading: string, list: S[], about: (s: S) => string, q: string): MenuEntry[] => {
    const query = q.trim().toLowerCase();
    const shown = heading.toLowerCase().includes(query) ? list : list.filter(s => s.name.toLowerCase().includes(query));
    if (!shown.length) return [];
    return [
      { kind: 'head', key, label: heading, color: groupColor(SUB_GROUP) },
      ...shown.map((s): MenuItem => ({
        key: `${key}:${s.name}`, label: <><b className="pm-mod">{s.name}</b> {moduleCount(s.module)}</>,
        color: getDef('sub').color, onSelect: () => onAddSub(freshSub(s)),
        title: `${about(s)}: ${s.module.sub!.patch.modules.map(m => defOf(m).name).join(', ')}.`, tipTitle: `${s.name} · sub-patch`,
      })),
    ];
  };
  /** My sub-patches, then each installed library under its own name, after the module families. */
  const subs = (q = ''): MenuEntry[] => [
    ...subsUnder(SUB_GROUP.id, SUB_GROUP.label, readSubs(), s => `Your sub-patch, saved ${s.saved.slice(0, 10)}`, q),
    ...readInstalled().flatMap(l => subsUnder('lib:' + l.name, l.name, l.subs, () => `From the library “${l.name}”`, q)),
  ];
  const manage: MenuItem = {
    key: 'libraries', label: 'Libraries…', onSelect: onLibraries, sep: true,
    title: 'Install a library of sub-patches or of modules written as code, or make a file of your sub-patches to share.',
  };
  /** Favourites, then recent additions that are not favourites, each under a heading, before the families. */
  const shortlists = (counts: ReadonlyMap<ModType, number>): MenuEntry[] => {
    const { favourites, recent } = readShortlists(), others = recent.filter(t => !favourites.includes(t));
    return [
      ...(favourites.length ? [{ kind: 'head' as const, key: 'fav', label: 'Favourites' }, ...favourites.map(item(counts, 'fav:'))] : []),
      ...(others.length ? [{ kind: 'head' as const, key: 'rec', label: 'Recently added' }, ...others.map(item(counts, 'rec:'))] : []),
    ];
  };
  // Favourites and recent ones first; then family by family under headings; search results keep their headings too, best match first
  const all = () => { const counts = inRack(); return [...shortlists(counts), ...withHeadings(allTypes(), item(counts)), ...subs(), manage]; };
  const search = moduleSearch(() => item(inRack()), subs);
  return <DropMenu label="Add module" title="Add a module to the end of the rack" button="+ Add module"
    entries={all} search={search} />;
}
