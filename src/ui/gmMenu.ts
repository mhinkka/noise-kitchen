// The General MIDI sub-menu of the Instrument menu: the instruments that have a program, in number order under their families.
import { gmFamily, gmName, gmOrder, type GmProgram } from '../core/generalMidi';
import type { MenuItem, MenuSearch, MenuSub } from './menuLists';

/** An instrument with its program and its menu entry. */
export interface GmEntry { gm: GmProgram; item: MenuItem }

/** What stands at an entry's right edge: its number, and the program's name unless the instrument goes by it. */
function hintOf({ gm, item }: GmEntry): string {
  const name = gmName(gm), same = typeof item.label === 'string' && item.label.toLowerCase() === name.toLowerCase();
  return gm === 'drums' ? (same ? '' : name) : same ? `${gm}` : `${gm} · ${name}`;
}

/** The sub-menu, with a sub-menu for each family that has an instrument. search: finds among the same instruments. */
export function gmMenu(list: readonly GmEntry[], search: MenuSearch): MenuSub {
  const families = new Map<string, MenuItem[]>();
  // Sorting keeps the order of those with the same number
  for (const e of [...list].sort((a, b) => gmOrder(a.gm) - gmOrder(b.gm))) {
    const name = gmFamily(e.gm), items = families.get(name) ?? [];
    items.push({ ...e.item, hint: hintOf(e) });
    families.set(name, items);
  }
  return {
    kind: 'sub', key: 'by-gm', label: 'Instruments by General MIDI',
    title: 'Instruments that stand for one of the 128 General MIDI programs, by family and number. Choose a program for your own in Instrument properties.',
    items: [...families].map(([name, items]) => ({ kind: 'sub', key: 'gm:' + name, label: name, items })), search,
  };
}
