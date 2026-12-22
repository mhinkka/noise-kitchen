// The ⋯ menu at the right of a toolbar: the items there is no room for, in their order, working here as they do there, each with a pin that
// brings it to the toolbar for good. What is pinned is changed in Settings too (toolbarSettings.tsx). Its place in the page is a panel under the button, which stays open while its controls are used.
import { createContext, useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { TOOLBARS, type ToolbarId, type ToolDef } from '../core/toolbars';
import { PIN } from './pinIcon';
import { toggleLines, togglePin } from './toolbarChoices';

/** Closes the ⋯ menu a control is in; null outside one. A menu opened in there is drawn over the page, and closes both once something is chosen. */
export const ToolsMenuClose = createContext<(() => void) | null>(null);

/** How near the panel comes to the edges of the window, in pixels. */
const EDGE = 8;
/** What has Esc before the panel does: menus and dialogs opened from it. */
const ABOVE = '.modmenu, .pm-over, .overlay';

/** What the menu shows: items there is no room for, and the control of each. */
interface Contents { bar: ToolbarId; items: readonly ToolDef[]; nodes: Readonly<Record<string, React.ReactNode>> }

/** The button and its panel. */
export function ToolsMenu({ bar, items, nodes }: Contents) {
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const close = useCallback(() => setOpen(false), []);
  return (
    <>
      <button ref={button} className={'icon tb-more' + (open ? ' on' : '')} aria-haspopup="dialog" aria-expanded={open} aria-label={`More tools: ${TOOLBARS[bar].label}`}
        title={open ? undefined : 'More tools: those there is no room for. Pin the ones that should always show.'} onClick={() => setOpen(o => !o)}>⋯</button>
      {open && <ToolsPanel {...{ bar, items, nodes, button }} onClose={close} />}
    </>
  );
}

/** The open panel. */
function ToolsPanel({ bar, items, nodes, button, onClose }: Contents & { button: React.RefObject<HTMLButtonElement>; onClose(): void }) {
  const panel = useRef<HTMLDivElement>(null);
  const [place, setPlace] = useState<React.CSSProperties>({});

  // Under the button and in line with its right edge, or over it where there is more room above
  useLayoutEffect(() => {
    const put = () => {
      const r = button.current!.getBoundingClientRect(), below = innerHeight - r.bottom - 4 - EDGE, above = r.top - 4 - EDGE;
      const up = below < Math.min(panel.current!.scrollHeight, 300) && above > below;
      setPlace({
        right: Math.max(EDGE, Math.min(innerWidth - r.right, innerWidth - EDGE - panel.current!.offsetWidth)),
        ...(up ? { bottom: innerHeight - r.top + 4, maxHeight: above } : { top: r.bottom + 4, maxHeight: below }),
      });
    };
    put();
    // Pinning may move the button, and items may change their width
    const watch = new ResizeObserver(put);
    watch.observe(button.current!.closest('.tools')!);
    watch.observe(panel.current!);
    addEventListener('resize', put);
    return () => { watch.disconnect(); removeEventListener('resize', put); };
  }, [button]);

  /** Whether the press now going on began in the panel, or in a menu or dialog opened from it, which React passes on here wherever in the page it is drawn. */
  const inside = useRef(false);
  useEffect(() => {
    const down = (e: PointerEvent) => {
      if (!inside.current && !button.current?.contains(e.target as Node)) onClose();
      inside.current = false;
    };
    const key = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || document.querySelector(ABOVE)) return;
      onClose();
      button.current?.focus();
    };
    addEventListener('pointerdown', down);
    addEventListener('keydown', key);
    return () => { removeEventListener('pointerdown', down); removeEventListener('keydown', key); };
  }, [button, onClose]);
  useEffect(() => { panel.current?.focus({ preventScroll: true }); }, []);

  const row = (x: ToolDef, i: number, all: readonly ToolDef[]) => (
    <li key={x.id} className={'tbm-row' + (i && all[i - 1].group !== x.group ? ' apart' : '') + (x.named ? ' named' : '')}>
      {!x.named && <span className="tbm-name">{x.name}</span>}
      <span className="tbm-ctl">{nodes[x.id]}</span>
      <button className="tbm-pin" aria-label={`Always show ${x.name} in the toolbar`} title="Pin: always show this in the toolbar. Settings, under Toolbars, lists what is pinned." onClick={() => togglePin(bar, x.id)}>{PIN}</button>
    </li>
  );
  return (
    <div className="tbm" ref={panel} role="dialog" aria-label={`More tools: ${TOOLBARS[bar].label}`} tabIndex={-1} style={place} onPointerDownCapture={() => { inside.current = true; }}>
      <ToolsMenuClose.Provider value={onClose}>
        <ul>{items.map(row)}</ul>
      </ToolsMenuClose.Provider>
      <button className="tbm-lines" onClick={() => toggleLines(bar)}
        title="Shows every tool in the toolbar, on as many lines as that takes. Settings, under Toolbars, takes this back.">Show all, on several lines</button>
    </div>
  );
}
