// A toolbar that stays on one line. Where there is not room for all its items, the least used ones move into its ⋯ menu (core/toolbarFit.ts,
// toolsMenu.tsx), which is there only then. It takes more lines only if the user pinned more than one holds, or chose to have several. What is in
// each toolbar is listed in core/toolbars.ts.
import { useCallback, useLayoutEffect, useRef, useState } from 'react';
import { fitItems, gapsAfter, type FitItem } from '../core/toolbarFit';
import { pinKey, TOOLBARS, type ToolbarId, type ToolDef, type ToolId } from '../core/toolbars';
import type { ViewGuideId } from '../core/viewGuides';
import { controlSize } from './controlSize';
import { useSettings } from './settings';
import { ToolsMenu } from './toolsMenu';
import { ViewHelpButton } from './viewHelpButton';

/** The room the ⋯ button takes, with the gap before it, in pixels: see .tb-more in 22-toolbar.css. The button has the size of the controls, the gap does not. */
const moreRoom = () => 6 + 36 * controlSize();

/** The toolbar. nodes: the control of each item, or nothing for one there is no use for now; guide: the guide of the view it belongs to, which its ? opens, and section where in it to begin; last: what always shows at the right end, after the ?. */
export function Toolbar<B extends ToolbarId>({ id, className = '', guide, section, nodes, last }: { id: B; className?: string; guide: ViewGuideId; section?: string; nodes: Readonly<Record<ToolId<B>, React.ReactNode>>; last?: React.ReactNode }) {
  const { toolbarPins, toolbarLines, controlSize: size } = useSettings();
  const { label } = TOOLBARS[id], given = nodes as Readonly<Record<string, React.ReactNode>>;
  const items = (TOOLBARS[id].items as readonly ToolDef[]).filter(x => given[x.id]);
  const row = useRef<HTMLDivElement>(null);
  /** The room for the items and the ⋯ button, and the width of each, in pixels. Those that left are still laid out, out of sight, so theirs are always known. */
  const [sizes, setSizes] = useState<{ room: number; of: Readonly<Record<string, number>> }>({ room: Infinity, of: {} });

  const measure = useCallback(() => {
    const el = row.current;
    if (!el) return;
    const of = Object.fromEntries([...el.querySelectorAll<HTMLElement>(':scope > .tb-item')].map(x => [x.dataset.tool!, Math.ceil(x.getBoundingClientRect().width)]));
    // The same whether the ⋯ button is there or not
    const room = el.clientWidth ? el.clientWidth + (el.parentElement!.querySelector(':scope > .tb-more') ? moreRoom() : 0) : Infinity;
    setSizes(s => (s.room === room && Object.keys(of).length === Object.keys(s.of).length && Object.keys(of).every(k => of[k] === s.of[k]) ? s : { room, of }));
  }, []);
  const ids = items.map(x => x.id).join();
  useLayoutEffect(() => {
    // It also tells the first sizes, before anything is drawn
    const watch = new ResizeObserver(measure);
    watch.observe(row.current!);
    row.current!.querySelectorAll(':scope > .tb-item').forEach(x => watch.observe(x));
    return () => watch.disconnect();
  }, [ids, measure, size]);

  const lines = toolbarLines.includes(id), pins = new Set(items.filter(x => toolbarPins.includes(pinKey(id, x.id))).map(x => x.id));
  const all: FitItem[] = items.map(x => ({ id: x.id, rank: x.rank, group: x.group, width: sizes.of[x.id] ?? 0 }));
  const { shown, wraps, more } = lines ? { shown: new Set(items.map(x => x.id)), wraps: true, more: false } : fitItems(all, sizes.room, pins, moreRoom());
  const gaps = gapsAfter(all.filter(x => shown.has(x.id)));
  const firstEnd = items.find(x => x.end)?.id;

  return (
    <div className={`tools tb ${className}` + (wraps ? ' multi' : '')} role="toolbar" aria-label={label}>
      <div className="tb-items" ref={row}>
        {items.flatMap(x => [
          x.id === firstEnd && <span key="space" className="tspacer" />,
          <span key={x.id} data-tool={x.id} className={'tb-item' + (shown.has(x.id) ? '' : ' away')} style={{ marginRight: gaps.get(x.id) ?? 0 }}>{given[x.id]}</span>,
        ])}
      </div>
      {more && <ToolsMenu bar={id} items={items.filter(x => !shown.has(x.id))} nodes={given} />}
      <ViewHelpButton view={guide} section={section} />
      {last}
    </div>
  );
}
