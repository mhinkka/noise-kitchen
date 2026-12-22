// What lists of modules are made of, shared by the Add module palette and the Instrument menu's Instruments by Module.
import { groupColor, groupTypes, MODULE_GROUPS } from '../core/moduleGroups';
import { searchModules } from '../core/moduleSearch';
import type { ModType } from '../core/types';
import { getDef, moduleOrder } from '../modules';
import type { MenuEntry, MenuSearch } from './menuLists';

/** Every module type that can be added, family by family; registered modules after the built-in ones of their family. */
export const allTypes = () => groupTypes([...MODULE_GROUPS.flatMap(g => g.types), ...moduleOrder().filter(t => t.startsWith('lib:'))]).flatMap(x => x.types);

/** Module entries under a heading per family; families with no entry in types are left out. */
export const withHeadings = (types: ModType[], entry: (t: ModType) => MenuEntry): MenuEntry[] =>
  groupTypes(types).flatMap(({ group, types: members }): MenuEntry[] => [
    { kind: 'head', key: group.id, label: group.label, color: groupColor(group) },
    ...members.map(entry),
  ]);

/**
 * The module search shared by the Add module palette and Instruments by Module: modules matching the query, best first, under their
 * family headings. entries is called once per search and gives the function that makes each module's
 * entry, so it can read fresh data; more adds further results after the modules.
 */
export const moduleSearch = (entries: () => (t: ModType) => MenuEntry, more: (q: string) => MenuEntry[] = () => []): MenuSearch => ({
  placeholder: 'Search: filter, drum, reverb…',
  find: q => [...withHeadings(searchModules(q), entries()), ...more(q)],
  empty: 'No module matches. Try what it does, such as “echo” or “keyboard”.',
});

/** A module's menu label: its name in bold, then its full name. */
export const modLabel = (t: ModType) => { const d = getDef(t); return <><b className="pm-mod">{d.name}</b> {d.full}</>; };
