// The Instrument menu, built on DropMenu: quick actions, then the instruments saved in this browser, and the presets
// by module, by category and by General MIDI program. Also what choosing an instrument is made of, shared with the Add track palette.
import { useMemo } from 'react';
import type { ModType, Patch } from '../core/types';
import { getDef } from '../modules';
import { instrumentCategories } from '../core/categories';
import { gmLabel, gmMatches, type GmProgram } from '../core/generalMidi';
import { isBuiltin, PRESETS } from '../presets';
import { instrumentCategoryStore } from './categoryStore';
import { Choices, type Choice } from './choices';
import { deleteSaved } from './deletions';
import { moduleTip } from './moduleTip';
import { DropMenu } from './dropMenu';
import { type MenuEntry, type MenuItem, type MenuSub, type TipSource } from './menuLists';
import { instrumentStore, readLibrary } from './library';
import { instrumentName, moduleSummary, type ExampleInfo } from '../core/instrumentInfo';
import { instrumentEntries } from './copyEntries';
import { gmMenu } from './gmMenu';
import type { RackTemplate } from '../core/rackTemplates';
import { newEntries } from './templates/templateMenu';
import type { InstrumentRef } from './properties/tipOpens';
import { allTypes, modLabel, moduleSearch, withHeadings } from './moduleEntries';

/** What Reload instrument does. */
export const RELOAD_TIP = 'Puts this track’s instrument back to how you last saved it, in the song or by itself, or to how it came with the app. An orange mark on a knob shows where it was. The clips, the mix and the lines of the track stay. Undo brings your changes back.';

/** The Instrument menu's quick actions. */
export type MenuAction = 'save' | 'manage' | 'copy' | 'clear' | 'match' | 'templates' | 'saveTemplate';

/** The entry that turns an instrument's knobs until it sounds like a recording, in every menu of instruments. */
export const matchEntry = (onSelect: () => void): MenuItem => ({ key: 'match', label: 'Match to a recording…', title: 'Turns the knobs of this instrument, or of the best of a kind, until a note on it sounds as much like a note of a recording as it can. You compare them by ear before anything changes.', onSelect });

/**
 * An instrument's tooltip: its name, its General MIDI program and description (Markdown) if any, and the modules it
 * uses. On a touch screen a long press opens it. info: an example instrument's details, kept beside it; any other
 * instrument carries its own in the rack. opens: where the instrument is, for a click on the tooltip to open its properties.
 */
export function instrumentTip(name: string, patch: Patch, opens: InstrumentRef, info?: ExampleInfo): TipSource {
  const gm = info?.gm ?? patch.gm;
  return { title: info?.desc ?? patch.desc, tipTitle: name, subtitle: gm ? gmLabel(gm) : undefined, modules: moduleSummary(patch), holdTip: true, markdown: true, opens };
}

/** Takes a chosen instrument and its name. info: an example instrument's details, kept beside it. */
export type LoadInstrument = (p: Patch, name: string, info?: ExampleInfo) => void;

/** An instrument to choose. key: what its menu entry and its star are known by. gm: the General MIDI program it stands for. info: an example instrument's details. */
export interface InstrumentChoice extends Choice<Patch> { key: string; gm?: GmProgram; info?: ExampleInfo }

/** Every instrument, built-in and saved in this browser. onLoad gets the one chosen; current: the one to mark. */
export function instrumentChoices(onLoad: LoadInstrument, current?: Patch): InstrumentChoice[] {
  const isCurrent = (name: string, mine: boolean) => !!current && name === instrumentName(current) && mine !== isBuiltin(current);
  /** info: an example instrument's details, kept beside it; your own carry theirs in the rack. */
  const choice = (key: string, name: string, value: Patch, mine: boolean, info?: ExampleInfo): InstrumentChoice => {
    const gm = info?.gm ?? value.gm;
    return {
      key, name, value, mine, gm, info, category: info?.category ?? value.category, matches: text => gmMatches(gm, text),
      entry: () => ({ key, label: name, ...instrumentTip(name, value, { instrument: mine ? 'saved' : 'preset', name }, info), cur: isCurrent(name, mine), onSelect: () => onLoad(value, name, info),
        remove: mine ? { name, run: () => deleteSaved(instrumentStore, name) } : undefined }),
    };
  };
  return [
    ...PRESETS.map(p => choice(p.name, p.name, p.patch, false, p)),
    ...readLibrary().map(s => choice('my:' + s.name, s.name, s.patch, true)),
  ];
}

/** The lists made of them, in the words for instruments. */
export const instrumentsToChoose = (list: readonly InstrumentChoice[]) => new Choices(list, instrumentCategories, {
  example: 'built-in', saved: 'My instruments', examples: 'Presets', savedColor: 'var(--strong)', none: 'No saved instruments yet. Save instrument in this menu keeps the one you have.',
  placeholder: 'Name or MIDI program', noMatch: 'No instrument has that in its name or MIDI program.',
  emptyCategory: 'No instrument in this category yet. Choose it in Instrument properties.',
});

/** The entry that opens Instrument properties, in every menu of instruments. */
export const propertiesEntry = (onSelect: () => void): MenuItem => ({ key: 'manage', label: 'Instrument properties…', title: 'Name, describe and categorise this instrument, see the modules it uses, save it in this browser, share it as a link, export its audio, or import and export it as a file.', onSelect });

/** The entry that saves the instrument, over the last one in every menu of instruments. keys: its shortcut, where that means the same one. */
export const saveEntry = (onSelect: () => void, keys?: string): MenuItem => ({ key: 'save', label: 'Save instrument', keys, title: 'Keeps the instrument in this browser under its name, in place of the one saved there before. If it has no name of its own yet, Instrument properties opens to give it one.', onSelect });

/** The sub-menus that every menu of instruments has: the user's own, all by category, and by General MIDI program. also: categories shown even when nothing is in them. */
export function instrumentLists(list: readonly InstrumentChoice[], also: readonly string[] = instrumentCategoryStore.all()): Record<'saved' | 'byCategory' | 'byGm', MenuSub> {
  const all = instrumentsToChoose(list);
  return {
    saved: all.saved(),
    byCategory: {
      kind: 'sub', key: 'by-category', label: 'Instruments by Category', title: 'Example instruments, and your own, by their musical role. Give your own a category in Instrument properties.',
      items: all.categories(also), search: all.search(),
    },
    byGm: gmMenu(list.flatMap(c => (c.gm ? [{ gm: c.gm, item: all.entryOf(c) }] : [])), instrumentsToChoose(list.filter(c => c.gm)).search()),
  };
}

/**
 * The Instrument button and menu; onLoad gets a chosen patch and its name, onAction a quick action.
 * inRack, read each time the menu opens, badges the modules in Instruments by Module the rack holds.
 */
export function InstrumentMenu({ name, patch, onLoad, onNew, onAction, onReload, inRack }: {
  /** The rack's instrument, whose name, description and modules the menu button's tooltip shows. */
  name: string; patch: Patch;
  onLoad: LoadInstrument;
  /** Begins a new instrument with a template's rack. */
  onNew(t: RackTemplate): void;
  /** Puts the instrument back to its original; undefined if it has none. */
  onReload?(): void;
  onAction(a: MenuAction): void; inRack(): ReadonlyMap<ModType, number>;
}) {
  // The rack's own instrument, as the button's tooltip; worked out again only when the rack changes
  const ownTip = useMemo(() => instrumentTip(name, patch, { instrument: 'track' }), [name, patch]);
  const entries = (): MenuEntry[] => {
    const counts = inRack(), list = instrumentChoices(onLoad, patch), all = instrumentsToChoose(list), { saved, byCategory, byGm } = instrumentLists(list);
    /** A module's entry in Instruments by Module: a sub-menu of the instruments, example and yours, that use it. */
    const byModule = (t: ModType): MenuEntry => {
      const d = getDef(t), n = counts.get(t) ?? 0, uses = (p: Patch) => p.modules.some(m => m.type === t);
      return {
        kind: 'sub', key: t, label: `${d.name} · ${d.full}`, show: modLabel(t), color: d.color, badge: n ? `×${n}` : undefined,
        title: moduleTip(t, n).text, tipTitle: moduleTip(t).title,
        empty: 'No instrument uses this module yet.',
        items: all.where(c => uses(c.value)).entries('mod:' + t),
      };
    };
    return [
      ...instrumentEntries(() => onAction('copy'), onLoad),
      saveEntry(() => onAction('save'), 'Ctrl+Shift+S'),
      propertiesEntry(() => onAction('manage')),
      ...(onReload ? [{ key: 'reload', label: 'Reload instrument', title: RELOAD_TIP, onSelect: onReload }] : []),
      matchEntry(() => onAction('match')),
      { key: 'clear', label: 'Remove all cables', sep: true, onSelect: () => onAction('clear') },
      ...newEntries('Empties this track’s rack, to build an instrument in.', onNew, () => onAction('templates'), () => onAction('saveTemplate')),
      saved,
      {
        kind: 'sub', key: 'by-module', label: 'Instruments by Module', title: 'Example instruments, and your own, that use a given module',
        // Family by family under headings, as in the Add module panel, and searched the same way
        items: withHeadings(allTypes(), byModule),
        search: moduleSearch(() => byModule),
      },
      byCategory, byGm,
    ];
  };
  return (
    <DropMenu label="Instrument" buttonClass="inst" buttonTip={ownTip}
      button={<><i className="pm-bar" style={{ background: instrumentCategories.color(patch.category) }} /><span className="inst-name">{name}</span></>} entries={entries} />
  );
}
