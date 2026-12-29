// A toolbar dropdown menu: a button opening a list of entries (menuLists.tsx). Used by the Instrument and Song menus, and the Welcome dialog.
import { useContext, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useLatest } from './hooks';
import { EDGE, MenuLists, rowHeight, tipAttrs, type MenuContent, type MenuEntry, type MenuItem, type MenuSearch, type TipSource } from './menuLists';
import { subscribeSaved } from './savedChanges';
import { ToolsMenuClose } from './toolsMenu';

/** How much room a list is given beside its button, in pixels. */
const LIST_WIDE = 280;

/**
 * Places the main list, of n entries, over the page: under its button at r and at least as wide, moved up over the button
 * where there is no room below, and at the right edge of the page where there is little room beside it. The place does not change while a search changes how many entries there are.
 */
function overPageStyle(r: DOMRect, n: number): React.CSSProperties {
  const h = window.innerHeight, w = window.innerWidth, top = Math.max(EDGE, Math.min(r.bottom + 4, h - EDGE - (n * rowHeight() + 10)));
  const across = w - r.left - EDGE < LIST_WIDE ? { left: 'auto', right: EDGE, maxWidth: w - 2 * EDGE } : { left: r.left, maxWidth: w - r.left - EDGE };
  return { position: 'fixed', top, ...across, minWidth: r.width, maxHeight: h - top - EDGE, overflowY: 'auto' };
}

/**
 * The dropdown. entries is called each time the menu opens, so it can read fresh data (saved instruments), and may give the main list's search too.
 * Choosing an item closes the menu; outside clicks and Escape close it too, and the down arrow on its button opens it. Up and down arrows move
 * between entries, right and left into sub-menus and back. A menu or sub-menu with a search has a box at its top that filters it; Enter there picks the first result, or opens it when it is a sub-menu.
 */
export function DropMenu({ button, buttonClass, buttonLabel, title, buttonTip, current, label, entries, search: given, overPage: over_, onChange = subscribeSaved }: {
  button: React.ReactNode; buttonClass?: string; title?: string;
  /** The button's accessible name, for one that shows only its arrow. */
  buttonLabel?: string;
  /** Whether what the button names is the one on show. */
  current?: boolean;
  /** The page tooltip of the button, in place of title, such as the instrument's own. Hidden while the menu is open. */
  buttonTip?: TipSource;
  label: string; entries(): MenuEntry[] | MenuContent;
  /** A search box at the top of the main list. */
  search?: MenuSearch;
  /** Draws the lists over the whole page rather than beside the button: for a button in a dialog, whose edges would cut them. */
  overPage?: boolean;
  /** Calls cb when what the entries show has changed while the menu is open; returns what stops it. Without it, that is anything saved. */
  onChange?(cb: () => void): () => void;
}) {
  // In a toolbar's ⋯ menu, whose edges would cut the lists too, choosing something closes that menu as well
  const closeTools = useContext(ToolsMenuClose), overPage = over_ || !!closeTools;
  const [list, setList] = useState<MenuEntry[] | MenuContent | null>(null); // null while closed
  const { entries: shown, search = given } = !list || Array.isArray(list) ? { entries: list } : list;
  /** Where the button was when the menu opened. */
  const [from, setFrom] = useState<DOMRect | null>(null);
  /** How it was opened, which says what in it has the keyboard first. */
  const [start, setStart] = useState<'keys' | 'pointer'>('pointer');
  const root = useRef<HTMLDivElement>(null);
  /** The lists, while they are drawn over the page. */
  const over = useRef<HTMLDivElement>(null);
  const open = list !== null;
  const close = () => setList(null);
  const openFrom = (el: HTMLElement, by: 'keys' | 'pointer') => { setFrom(el.getBoundingClientRect()); setStart(by); setList(entries()); };

  useEffect(() => {
    if (!open) return;
    const down = (e: PointerEvent) => { if (![root, over].some(r => r.current?.contains(e.target as Node))) close(); };
    const key = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      close();
      // In a dialog, Esc closes only the menu: the dialog leaves alone a key already dealt with
      if (overPage) e.preventDefault();
      root.current?.querySelector('button')?.focus();
    };
    // Lists over the page do not move with their button
    const moved = () => {
      const now = root.current?.getBoundingClientRect();
      if (overPage && from && now && Math.hypot(now.left - from.left, now.top - from.top) > 1) close();
    };
    window.addEventListener('pointerdown', down);
    window.addEventListener('keydown', key, overPage);
    window.addEventListener('scroll', moved, true);
    window.addEventListener('resize', moved);
    return () => {
      window.removeEventListener('pointerdown', down);
      window.removeEventListener('keydown', key, overPage);
      window.removeEventListener('scroll', moved, true);
      window.removeEventListener('resize', moved);
    };
  }, [open, overPage, from]);

  // What is saved changed under the open menu: an entry's bin, or an undo of it
  const entriesRef = useLatest(entries), onChangeRef = useLatest(onChange);
  useEffect(() => (open ? onChangeRef.current(() => setList(entriesRef.current())) : undefined), [open, entriesRef, onChangeRef]);

  const choose = (it: MenuItem) => { close(); closeTools?.(); it.onSelect(); };
  const main = shown && (
    <MenuLists label={label} entries={shown} search={search} className="pm-list" start={start} onChoose={choose}
      style={overPage && from ? overPageStyle(from, shown.length + (search ? 1 : 0)) : undefined} />
  );

  return (
    <div className="pmenu" ref={root}>
      <button className={buttonClass} aria-label={buttonLabel} aria-current={current} aria-haspopup="menu" aria-expanded={open} {...(buttonTip ? (open ? {} : tipAttrs(buttonTip)) : { title })}
        onKeyDown={e => { if (e.key === 'ArrowDown' && !open) { e.preventDefault(); openFrom(e.currentTarget, 'keys'); } }}
        onClick={e => { if (open) close(); else openFrom(e.currentTarget, e.detail === 0 ? 'keys' : 'pointer'); }}>
        {button}<span className="pm-caret">▾</span>
      </button>
      {overPage ? list && createPortal(<div className="tools pm-over" ref={over}>{main}</div>, document.body) : main}
    </div>
  );
}
