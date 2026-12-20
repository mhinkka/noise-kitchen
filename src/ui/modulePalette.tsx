// The Add module palette at the left of the rack: every module with its full name, saved sub-patches and
// libraries, favourites first, and a search box that finds modules by name or by what they do.
import { memo, useMemo, useState } from 'react';
import { groupColor, SUB_GROUP } from '../core/moduleGroups';
import { libSubKey, mySubKey, parseKey, type ShortlistKey } from '../core/moduleFavourites';
import { moduleSummary } from '../core/instrumentInfo';
import { moduleCount } from '../core/subLibraryFile';
import type { ModType, ModuleState } from '../core/types';
import { getDef } from '../modules';
import type { MenuEntry, MenuItem, MenuSearch, MenuStar } from './dropMenu';
import { allTypes, modLabel, moduleSearch, withHeadings } from './moduleEntries';
import { noteAdded, readShortlists, toggleFavouriteEntry } from './moduleFavouriteStore';
import { moduleTip } from './moduleTip';
import { Palette } from './palette';
import { useSavedVersion } from './savedChanges';
import { setSettings, useSettings } from './settings';
import { readInstalled } from './subLibraries';
import { freshSub, readSubs, type SavedSub } from './subLibrary';

/** What the palette does. */
interface PaletteActions {
  onAdd(t: ModType): void;
  /** Adds a copy of a saved sub-patch (see subLibrary.ts). */
  onAddSub(m: ModuleState): void;
  /** Opens the Libraries dialog. */
  onLibraries(): void;
}

/** The palette's entries and search. counts: how many of each module the rack holds, for the badges; recent: what was added last. */
function moduleEntries(counts: ReadonlyMap<ModType, number>, recent: readonly ShortlistKey[], { onAdd, onAddSub, onLibraries }: PaletteActions): { entries: MenuEntry[]; search: MenuSearch } {
  const { favourites } = readShortlists();
  /** A star that makes the entry with shortlist key k a favourite, or stops it being one. */
  const star = (k: ShortlistKey, name: string): MenuStar => {
    const on = favourites.includes(k);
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
    const favs = favourites.map(shortEntry(counts, 'fav:')).filter((e): e is MenuItem => !!e);
    const recents = recent.filter(k => !favourites.includes(k)).map(shortEntry(counts, 'rec:')).filter((e): e is MenuItem => !!e);
    return [
      ...(favs.length ? [{ kind: 'head' as const, key: 'fav', label: 'Favourites' }, ...favs] : []),
      ...(recents.length ? [{ kind: 'head' as const, key: 'rec', label: 'Recently added' }, ...recents] : []),
    ];
  };
  // Favourites and recent ones first; then family by family under headings; search results keep their headings too, best match first
  return {
    entries: [...shortlists(counts), ...withHeadings(allTypes(), item(counts)), ...subs(), manage],
    search: moduleSearch(() => item(counts), subs),
  };
}

/** The palette. inRack: the types of the modules in the rack, one on each line, so that it changes only when they do. */
export const ModulePalette = memo(function ModulePalette({ inRack, onAdd, onAddSub, onLibraries }: PaletteActions & { inRack: string }) {
  const { showModules: open } = useSettings();
  const version = useSavedVersion();
  // Adding a module moves it to the top of Recently added. That shows once the mouse has left, as everything
  // under it would otherwise move away from the pointer between two clicks
  const [recent, setRecent] = useState(() => readShortlists().recent);
  const refresh = () => setRecent(readShortlists().recent);
  const setOpen = (on: boolean) => { setSettings({ showModules: on }); refresh(); };
  const { entries, search } = useMemo(() => {
    void version; // what is saved is read again when it changes
    const counts = new Map<ModType, number>();
    for (const t of inRack.split('\n') as ModType[]) counts.set(t, (counts.get(t) ?? 0) + 1);
    return moduleEntries(counts, recent, { onAdd, onAddSub, onLibraries });
  }, [inRack, version, recent, onAdd, onAddSub, onLibraries]);
  return <Palette label="Add module" tip="Adds the module you click to the end of the rack." open={open} onOpen={setOpen} entries={entries} search={search} onLeave={refresh} />;
});
