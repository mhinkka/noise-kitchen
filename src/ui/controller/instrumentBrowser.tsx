// A list of the instruments for the main knob of a MIDI controller: turn to go through it, click to load. It closes by
// itself when it is left alone.
import { useEffect } from 'react';
import { instrumentCategories, sameCategory } from '../../core/categories';
import { instrumentChoices, type LoadInstrument } from '../presetMenu';

/** One instrument in the list, under a heading. */
export interface BrowserItem { key: string; name: string; group: string; color?: string; load(): void }

/** How many instruments show above and below the one the knob is at, and how long the list waits, in ms. */
const AROUND = 4, PATIENCE = 8000;

/** Every instrument in the order of the list: your own first, then the examples by category. */
export function browserItems(onLoad: LoadInstrument): BrowserItem[] {
  const list = instrumentChoices(onLoad), examples = list.filter(c => !c.mine);
  const items = (some: typeof list, group: string) => [...some].sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base', numeric: true }))
    .map((c): BrowserItem => ({ key: c.key, name: c.name, group, color: instrumentCategories.color(c.category), load: () => c.entry().onSelect() }));
  return [
    ...items(list.filter(c => c.mine), 'My instruments'),
    ...instrumentCategories.order(examples.flatMap(c => c.category ?? []))
      .flatMap(g => items(examples.filter(c => !!c.category && sameCategory(c.category, g)), g)),
  ];
}

/** The start of the group some groups on from where the list is, going no further than its ends. */
export function groupFrom(items: readonly Pick<BrowserItem, 'group'>[], at: number, steps: number): number {
  const starts = items.flatMap((x, i) => (i && items[i - 1].group === x.group ? [] : [i]));
  const now = starts.filter(s => s <= at).length - 1;
  return starts[Math.min(starts.length - 1, Math.max(0, now + steps))] ?? 0;
}

/** The list around item `at`. */
export function InstrumentBrowser({ items, at, onPick, onClose }: { items: readonly BrowserItem[]; at: number; onPick(i: number): void; onClose(): void }) {
  useEffect(() => {
    const t = window.setTimeout(onClose, PATIENCE);
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); onClose(); } };
    addEventListener('keydown', esc, true);
    return () => { clearTimeout(t); removeEventListener('keydown', esc, true); };
  }, [at, onClose]);
  const from = Math.max(0, Math.min(at - AROUND, items.length - 2 * AROUND - 1));
  return (
    <div className="cbrowse" role="listbox" aria-label="Instruments, for the controller’s main knob">
      <header><b>{items[at]?.group}</b><span>Turn to look, click to load</span></header>
      {items.slice(from, from + 2 * AROUND + 1).map((x, i) => (
        <div key={x.key} role="option" aria-selected={from + i === at} className={from + i === at ? 'on' : undefined} onClick={() => onPick(from + i)}>
          <i className="pm-bar" style={{ background: x.color }} />{x.name}
        </div>
      ))}
    </div>
  );
}
