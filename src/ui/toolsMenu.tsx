// The ⋯ menu at the right of a toolbar: every item of the toolbar in its order, working here as it does there, each with a pin that keeps it in
// the toolbar. Its place in the page is a panel under the button, which stays open while its controls are used.
import { createContext, useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { ToolItem } from './toolbar';

/** Closes the ⋯ menu a control is in; null outside one. A menu opened in there is drawn over the page, and closes both once something is chosen. */
export const ToolsMenuClose = createContext<(() => void) | null>(null);

/** How near the panel comes to the edges of the window, in pixels. */
const EDGE = 8;
/** What has Esc before the panel does: menus and dialogs opened from it. */
const ABOVE = '.modmenu, .pm-over, .overlay';

/** The pin on a row's button. */
const PIN = <svg viewBox="0 0 16 16" width="15" height="15" aria-hidden="true"><path fill="currentColor" d="M5 1.5h6v1.4l-1 .8v3.4l2 2v1.4H8.7V15h-1.4v-4.5H4V9.1l2-2V3.7l-1-.8z" /></svg>;

/** The button and its panel. bar: what the toolbar is called; pins and lines: what the user chose, and what changes them. */
export function ToolsMenu({ bar, items, pins, onPin, lines, onLines }: {
  bar: string; items: readonly ToolItem[]; pins: ReadonlySet<string>; onPin(id: string): void; lines: boolean; onLines(): void;
}) {
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const close = useCallback(() => setOpen(false), []);
  return (
    <>
      <button ref={button} className={'icon tb-more' + (open ? ' on' : '')} aria-haspopup="dialog" aria-expanded={open} aria-label={`All tools: ${bar}`}
        title={open ? undefined : 'All tools of this toolbar, also those there is no room for. Pin the ones that should always show.'} onClick={() => setOpen(o => !o)}>⋯</button>
      {open && <ToolsPanel {...{ bar, items, pins, onPin, lines, onLines, button }} onClose={close} />}
    </>
  );
}

/** The open panel. */
function ToolsPanel({ bar, items, pins, onPin, lines, onLines, button, onClose }: {
  bar: string; items: readonly ToolItem[]; pins: ReadonlySet<string>; onPin(id: string): void; lines: boolean; onLines(): void;
  button: React.RefObject<HTMLButtonElement>; onClose(): void;
}) {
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

  const row = (x: ToolItem, i: number, all: readonly ToolItem[]) => (
    <li key={x.id} className={'tbm-row' + (i && all[i - 1].group !== x.group ? ' apart' : '') + (x.named ? ' named' : '')}>
      {!x.named && <span className="tbm-name">{x.name}</span>}
      <span className="tbm-ctl">{x.node}</span>
      <button className={'tbm-pin' + (pins.has(x.id) ? ' on' : '')} aria-pressed={pins.has(x.id)} aria-label={`Always show ${x.name} in the toolbar`}
        title={pins.has(x.id) ? 'Pinned: always in the toolbar. Click to show it only while there is room.' : 'Pin: always show this in the toolbar'} onClick={() => onPin(x.id)}>{PIN}</button>
    </li>
  );
  return (
    <div className="tbm" ref={panel} role="dialog" aria-label={`All tools: ${bar}`} tabIndex={-1} style={place} onPointerDownCapture={() => { inside.current = true; }}>
      <ToolsMenuClose.Provider value={onClose}>
        <ul>{items.map(row)}</ul>
      </ToolsMenuClose.Provider>
      <button className={'tbm-lines' + (lines ? ' on' : '')} aria-pressed={lines} onClick={onLines}
        title="Shows every tool in the toolbar, on as many lines as that takes"><i className="swled" />Show all, on several lines</button>
    </div>
  );
}
