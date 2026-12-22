// A toolbar that stays on one line. Where there is not room for all its items, the least used ones leave it (core/toolbarFit.ts); its ⋯ menu
// (toolsMenu.tsx) holds them all. It takes more lines only if the user pinned more than one holds, or chose to have several.
import { useCallback, useLayoutEffect, useRef, useState } from 'react';
import { fitItems, gapsAfter, type FitItem } from '../core/toolbarFit';
import { getSettings, setSettings, useSettings } from './settings';
import { ToolsMenu } from './toolsMenu';

/** One thing in a toolbar, which may be a few controls that are of use only together, such as Undo and Redo. */
export interface ToolItem {
  id: string;
  /** What it is, in the ⋯ menu. */
  name: string;
  /** Whether the control says its name itself, so that the menu need not. */
  named?: boolean;
  /** How often it is used: when room runs out, the lowest leaves first. */
  rank: number;
  /** Items beside each other with the same group stand close together; there is an empty space between groups. */
  group: string;
  /** Whether it stands at the right. All that follow must too. */
  end?: boolean;
  node: React.ReactNode;
}

/** The set with an id added, or taken out if it was in. */
const toggled = (list: readonly string[], id: string) => (list.includes(id) ? list.filter(x => x !== id) : [...list, id]);

/** The toolbar. id: its name in the settings; last: what always shows after the ⋯ button, and so is not in its menu. */
export function Toolbar({ id, label, className = '', items, last }: { id: string; label: string; className?: string; items: readonly ToolItem[]; last?: React.ReactNode }) {
  const { toolbarPins, toolbarLines } = useSettings();
  const row = useRef<HTMLDivElement>(null);
  /** The room for the items and the width of each, in pixels. Those that left are still laid out, out of sight, so theirs are always known. */
  const [sizes, setSizes] = useState<{ room: number; of: Readonly<Record<string, number>> }>({ room: Infinity, of: {} });

  const measure = useCallback(() => {
    const el = row.current;
    if (!el) return;
    const of = Object.fromEntries([...el.querySelectorAll<HTMLElement>(':scope > .tb-item')].map(x => [x.dataset.tool!, Math.ceil(x.getBoundingClientRect().width)]));
    const room = el.clientWidth || Infinity;
    setSizes(s => (s.room === room && Object.keys(of).length === Object.keys(s.of).length && Object.keys(of).every(k => of[k] === s.of[k]) ? s : { room, of }));
  }, []);
  const ids = items.map(x => x.id).join();
  useLayoutEffect(() => {
    // It also tells the first sizes, before anything is drawn
    const watch = new ResizeObserver(measure);
    watch.observe(row.current!);
    row.current!.querySelectorAll(':scope > .tb-item').forEach(x => watch.observe(x));
    return () => watch.disconnect();
  }, [ids, measure]);

  const key = (item: string) => `${id}.${item}`, lines = toolbarLines.includes(id);
  const pins = new Set(items.filter(x => toolbarPins.includes(key(x.id))).map(x => x.id));
  const all: FitItem[] = items.map(x => ({ id: x.id, rank: x.rank, group: x.group, width: sizes.of[x.id] ?? 0 }));
  const { shown, wraps } = lines ? { shown: new Set(items.map(x => x.id)), wraps: true } : fitItems(all, sizes.room, pins);
  const gaps = gapsAfter(all.filter(x => shown.has(x.id)));
  const firstEnd = items.find(x => x.end)?.id;

  return (
    <div className={`tools tb ${className}` + (wraps ? ' multi' : '')} role="toolbar" aria-label={label}>
      <div className="tb-items" ref={row}>
        {items.flatMap(x => [
          x.id === firstEnd && <span key="space" className="tspacer" />,
          <span key={x.id} data-tool={x.id} className={'tb-item' + (shown.has(x.id) ? '' : ' away')} style={{ marginRight: gaps.get(x.id) ?? 0 }}>{x.node}</span>,
        ])}
      </div>
      <ToolsMenu bar={label} items={items} pins={pins} onPin={item => setSettings({ toolbarPins: toggled(getSettings().toolbarPins, key(item)) })}
        lines={lines} onLines={() => setSettings({ toolbarLines: toggled(getSettings().toolbarLines, id) })} />
      {last}
    </div>
  );
}
