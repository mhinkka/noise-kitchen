// The toolbar's two dropdowns, both built on DropMenu: the Instrument menu (quick actions, then the
// instruments saved in this browser, and the presets by module and by category) and the Add module menu.
import { MODULE_GROUPS } from '../core/moduleGroups';
import { searchModules } from '../core/moduleSearch';
import type { ModType, Patch } from '../core/types';
import { getDef, getSpec } from '../modules';
import { CATEGORIES, PRESETS } from '../presets';
import { DropMenu, type MenuEntry, type MenuItem } from './dropMenu';
import { readLibrary } from './library';

/** The Instrument menu's quick actions. */
export type MenuAction = 'save' | 'manage' | 'new' | 'clear';

/** Name of the category with the instruments saved in this browser. */
const SAVED = 'My instruments';


/** A copy of list sorted alphabetically by name, ignoring case and accents. */
const byName = <T extends { name: string }>(list: T[]) =>
  [...list].sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base', numeric: true }));

/** A module's menu label: its name in bold, then its full name. */
const modLabel = (t: ModType) => { const d = getDef(t); return <><b className="pm-mod">{d.name}</b> {d.full}</>; };

/** Whether a name is a placeholder that should not be saved as is. */
export const isUntitled = (n: string) => !n.trim() || n === 'Untitled';

/** The Instrument button and menu; onLoad gets a chosen patch and its name, onAction a quick action. */
export function InstrumentMenu({ name, onLoad, onAction }: {
  name: string; onLoad(p: Patch, name: string): void; onAction(a: MenuAction): void;
}) {
  const inst = (n: string, patch: Patch, desc?: string): MenuItem =>
    ({ key: n, label: n, title: desc, cur: n === name, onSelect: () => onLoad(patch, n) });
  const entries = (): MenuEntry[] => [
    { key: 'save', label: isUntitled(name) ? 'Save…' : `Save “${name}”`, hint: 'Ctrl+S', onSelect: () => onAction('save') },
    { key: 'manage', label: 'Save as, import, export…', onSelect: () => onAction('manage') },
    { key: 'new', label: 'New empty rack', onSelect: () => onAction('new') },
    { key: 'clear', label: 'Remove all cables', sep: true, onSelect: () => onAction('clear') },
    {
      kind: 'sub', key: SAVED, label: SAVED, sep: true, empty: 'No saved instruments yet. Use Save at the top of this menu.',
      items: byName(readLibrary()).map(s => inst(s.name, s.patch)),
    },
    {
      kind: 'sub', key: 'by-module', label: 'Instruments by Module', title: 'Example instruments that use a given module',
      // Family by family, as in the Add module menu
      items: MODULE_GROUPS.flatMap((g, gi) => g.types.map((t, i): MenuEntry => {
        const d = getDef(t);
        return {
          kind: 'sub', key: t, label: `${d.name} · ${d.full}`, show: modLabel(t), color: d.color,
          title: getSpec(t).doc.purpose, tipTitle: `${d.name} · ${d.full}`,
          sep: i === g.types.length - 1 && gi < MODULE_GROUPS.length - 1,
          empty: 'No example instrument uses this module yet.',
          items: byName(PRESETS.filter(p => p.patch.modules.some(m => m.type === t))).map(p => inst(p.name, p.patch, p.desc)),
        };
      })),
    },
    {
      kind: 'sub', key: 'by-category', label: 'Instruments by Category', title: 'Example instruments by their musical role',
      // Alphabetical, except that Getting started comes first
      items: [CATEGORIES[0], ...byName(CATEGORIES.slice(1).map(c => ({ name: c }))).map(c => c.name)].map((c): MenuEntry => ({
        kind: 'sub', key: c, label: c, items: byName(PRESETS.filter(p => p.category === c)).map(p => inst(p.name, p.patch, p.desc)),
      })),
    },
  ];
  return (
    <DropMenu label="Instrument" buttonClass="inst" title="Load a preset or saved instrument, save, import or export"
      button={<span className="inst-name">{name}</span>} entries={entries} />
  );
}

/**
 * The Add module button and menu: every module with its full name, and a search box that finds
 * modules by name or by what they do. onAdd gets the chosen type.
 */
export function AddModuleMenu({ onAdd }: { onAdd(t: ModType): void }) {
  const item = (t: ModType, sep = false): MenuItem => {
    const d = getDef(t);
    return {
      key: t, label: modLabel(t), color: d.color, sep, onSelect: () => onAdd(t),
      title: getSpec(t).doc.purpose, tipTitle: `${d.name} · ${d.full}`,
    };
  };
  // Family by family, with a line between families
  const all = () => MODULE_GROUPS.flatMap((g, gi) => g.types.map((t, i) => item(t, i === g.types.length - 1 && gi < MODULE_GROUPS.length - 1)));
  const search = {
    placeholder: 'Search: filter, drum, reverb…',
    find: (q: string) => searchModules(q).map(t => item(t)),
    empty: 'No module matches. Try what it does, such as “echo” or “keyboard”.',
  };
  return <DropMenu label="Add module" title="Add a module to the end of the rack" button="+ Add module"
    entries={all} search={search} />;
}
