// A toolbar dropdown menu: a button opening a list of entries (menuLists.tsx). Used by the Instrument and Song menus, and the Welcome dialog.
import { useContext, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useLatest } from './hooks';
import { EDGE, MenuLists, ROW, tipAttrs, type MenuEntry, type MenuItem, type MenuSearch, type TipSource } from './menuLists';
import { subscribeSaved } from './savedChanges';
import { ToolsMenuClose } from './toolsMenu';

/**
 * Places the main list, of n entries, over the page: under its button at r and at least as wide, moved up over the button
 * where there is no room below. The place does not change while a search changes how many entries there are.
 */
function overPageStyle(r: DOMRect, n: number): React.CSSProperties {
  const h = window.innerHeight, top = Math.max(EDGE, Math.min(r.bottom + 4, h - EDGE - (n * ROW + 10)));
  return { position: 'fixed', top, left: r.left, minWidth: r.width, maxWidth: window.innerWidth - r.left - EDGE, maxHeight: h - top - EDGE, overflowY: 'auto' };
}

/**
 * The dropdown. entries is called each time the menu opens, so it can read fresh data (saved instruments).
 * Choosing an item closes the menu; outside clicks and Escape close it too. Up and down arrows move
 * between entries. A menu or sub-menu with a search has a box at its top that filters it; Enter there picks the first result, or opens it when it is a sub-menu.
 */
export function DropMenu({ button, buttonClass, buttonLabel, title, buttonTip, label, entries, search, overPage: over_ }: {
  button: React.ReactNode; buttonClass?: string; title?: string;
  /** The button's accessible name, for one that shows only its arrow. */
  buttonLabel?: string;
  /** The page tooltip of the button, in place of title, such as the instrument's own. Hidden while the menu is open. */
  buttonTip?: TipSource;
  label: string; entries(): MenuEntry[];
  /** A search box at the top of the main list. */
  search?: MenuSearch;
  /** Draws the lists over the whole page rather than beside the button: for a button in a dialog, whose edges would cut them. */
  overPage?: boolean;
}) {
  // In a toolbar's ⋯ menu, whose edges would cut the lists too, choosing something closes that menu as well
  const closeTools = useContext(ToolsMenuClose), overPage = over_ || !!closeTools;
  const [list, setList] = useState<MenuEntry[] | null>(null); // null while closed
  /** Where the button was when the menu opened. */
  const [from, setFrom] = useState<DOMRect | null>(null);
  const root = useRef<HTMLDivElement>(null);
  /** The lists, while they are drawn over the page. */
  const over = useRef<HTMLDivElement>(null);
  const open = list !== null;
  const close = () => setList(null);

  useEffect(() => {
    if (!open) return;
    const down = (e: PointerEvent) => { if (![root, over].some(r => r.current?.contains(e.target as Node))) close(); };
    const key = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      close();
      // In a dialog, Esc closes only the menu: the dialog leaves alone a key already dealt with
      if (overPage) { e.preventDefault(); root.current?.querySelector('button')?.focus(); }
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
  const entriesRef = useLatest(entries);
  useEffect(() => (open ? subscribeSaved(() => setList(entriesRef.current())) : undefined), [open, entriesRef]);

  const choose = (it: MenuItem) => { close(); closeTools?.(); it.onSelect(); };
  const main = list && (
    <MenuLists label={label} entries={list} search={search} className="pm-list" onChoose={choose}
      style={overPage && from ? overPageStyle(from, list.length + (search ? 1 : 0)) : undefined} />
  );

  return (
    <div className="pmenu" ref={root}>
      <button className={buttonClass} aria-label={buttonLabel} aria-haspopup="menu" aria-expanded={open} {...(buttonTip ? (open ? {} : tipAttrs(buttonTip)) : { title })}
        onClick={e => (open ? close() : (setFrom(e.currentTarget.getBoundingClientRect()), setList(entries())))}>
        {button}<span className="pm-caret">▾</span>
      </button>
      {overPage ? list && createPortal(<div className="tools pm-over" ref={over}>{main}</div>, document.body) : main}
    </div>
  );
}
