// A toolbar dropdown menu: a button opening a list of items, where an item can open a sub-menu, and
// sub-menus can hold further sub-menus. Sub-menus are flyouts beside their entry (or inline on a
// narrow screen). Used by the Instrument and Add module menus.
//
// Flyouts are drawn as siblings of the main list, not inside the list they open from: a long list
// scrolls, and Safari on iPad clips everything inside a scrolling element, even fixed-position flyouts.
import { useEffect, useRef, useState } from 'react';

/** An entry that does something when chosen. */
export interface MenuItem {
  kind?: 'item';
  key: string;
  label: React.ReactNode;
  /** Short text at the right edge, such as a shortcut. */
  hint?: string;
  /** A small rounded badge at the right edge, such as how many of a module the rack holds. */
  badge?: string;
  /** Tooltip text, shown beside the menu. */
  title?: string;
  /** Tooltip heading; without it the tooltip has none. */
  tipTitle?: string;
  /** Marks the current choice. */
  cur?: boolean;
  /** Draws a separator below the entry. */
  sep?: boolean;
  /** Draws a bar of this colour before the label: a module's family colour. */
  color?: string;
  onSelect(): void;
}

/** An entry that opens a sub-menu of items or further sub-menus. */
export interface MenuSub {
  kind: 'sub';
  key: string;
  /** Plain label, also the sub-menu's accessible name. */
  label: string;
  /** Shown in place of label when given, such as a module name in bold. */
  show?: React.ReactNode;
  /** A small rounded badge before the entry count, such as how many of a module the rack holds. */
  badge?: string;
  items: MenuEntry[];
  /** Shown in the sub-menu while it has no items. */
  empty?: string;
  /** Tooltip text, shown beside the menu. */
  title?: string;
  /** Tooltip heading. */
  tipTitle?: string;
  sep?: boolean;
  /** Draws a bar of this colour before the label: a module's family colour. */
  color?: string;
}

/** A heading over the entries after it, such as a module family. Not an entry: it cannot be chosen or focused. */
export interface MenuHeading {
  kind: 'head';
  key: string;
  label: string;
  /** Tints the heading, such as with a module family's colour. */
  color?: string;
}

export type MenuEntry = MenuItem | MenuSub | MenuHeading;

/** The entries that can be chosen or opened, without headings. */
const choosable = (items: MenuEntry[]) => items.filter((e): e is MenuItem | MenuSub => e.kind !== 'head');

/** A search box at the top of a menu: while it holds text, the menu shows find()'s results instead. */
export interface MenuSearch {
  placeholder: string;
  /** The entries matching the query, best first. */
  find(query: string): MenuEntry[];
  /** Shown when nothing matches. */
  empty: string;
}

/** Gap between a flyout and the screen edge, in pixels. */
const EDGE = 8;
/** Below this width, sub-menus open inline under their entry instead of as flyouts. */
const NARROW = '(max-width: 700px)';

/** Height of one menu entry, in pixels, for estimating a flyout's height before it is drawn. */
const ROW = 34;

/**
 * The page tooltip's attributes for a menu entry (see Tooltip), placed beside the menu so it hides no
 * entries: to the right, or to the left for an entry whose sub-menu opens on the right.
 */
const tipOf = (e: MenuItem | MenuSub) =>
  e.title ? { 'data-tip': e.title, 'data-tip-title': e.tipTitle, 'data-tip-side': e.kind === 'sub' ? 'left' : 'right' } : {};

/** Places a flyout of n entries beside the entry at rect: to its right (or left if there is no room), kept on screen. */
function flyoutStyle(rect: DOMRect, n: number): React.CSSProperties {
  const h = window.innerHeight, height = Math.min(Math.max(1, n) * ROW + 10, h - 2 * EDGE);
  // Open downwards from the entry, moving up only as far as needed to fit
  const top = Math.max(EDGE, Math.min(rect.top - 5, h - EDGE - height));
  const side: React.CSSProperties = rect.right + 2 + 200 <= window.innerWidth - EDGE
    ? { left: rect.right + 2 }
    : { left: 'auto', right: Math.max(EDGE, window.innerWidth - rect.left + 2) };
  return { position: 'fixed', top, maxHeight: h - top - EDGE, ...side };
}

/** Moves keyboard focus to the next (step 1) or previous (−1) menu entry inside root, wrapping around. */
function focusEntry(root: HTMLElement, step: number) {
  const all = [...root.querySelectorAll<HTMLElement>('input.pm-search, [role=menuitem]')];
  const i = all.indexOf(document.activeElement as HTMLElement);
  all[(i + step + all.length) % all.length]?.focus();
}

/**
 * The dropdown. entries is called each time the menu opens, so it can read fresh data (saved instruments).
 * Choosing an item closes the menu; outside clicks and Escape close it too. Up and down arrows move
 * between entries. With search, a box at the top filters the menu; Enter there picks the first result.
 */
export function DropMenu({ button, buttonClass, title, label, entries, search }: {
  button: React.ReactNode; buttonClass?: string; title?: string; label: string; entries(): MenuEntry[]; search?: MenuSearch;
}) {
  const [list, setList] = useState<MenuEntry[] | null>(null); // null while closed
  const [query, setQuery] = useState('');
  const searchBox = useRef<HTMLInputElement>(null);
  // Keys of the open sub-menus, one per level, and where each one's entry is on screen
  const [path, setPath] = useState<{ key: string; rect: DOMRect }[]>([]);
  const root = useRef<HTMLDivElement>(null);
  const open = list !== null;
  const close = () => { setList(null); setPath([]); setQuery(''); };

  // With a mouse or trackpad, typing searches at once. Touch screens wait for a tap on the box, so
  // the on-screen keyboard does not cover the menu.
  useEffect(() => {
    if (open && window.matchMedia('(pointer: fine)').matches) searchBox.current?.focus();
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const down = (e: PointerEvent) => { if (!root.current?.contains(e.target as Node)) close(); };
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') close(); };
    window.addEventListener('pointerdown', down);
    window.addEventListener('keydown', key);
    return () => { window.removeEventListener('pointerdown', down); window.removeEventListener('keydown', key); };
  }, [open]);

  /** Opens sub-menu key at level depth (closing deeper ones), or only closes deeper ones when key is null. */
  const openAt = (depth: number, key: string | null, el?: Element) =>
    setPath(p => (key && el ? [...p.slice(0, depth), { key, rect: el.getBoundingClientRect() }] : p.slice(0, depth)));
  const isOpen = (depth: number, key: string) => path[depth]?.key === key;

  const choose = (it: MenuItem) => { close(); it.onSelect(); };
  // On a narrow screen sub-menus open inline, inside their entry; otherwise as flyouts beside it
  const narrow = open && window.matchMedia(NARROW).matches;
  const item = (it: MenuItem) => (
    <button role="menuitem" {...tipOf(it)} className={it.cur ? 'cur' : undefined} onClick={() => choose(it)}>
      {it.color && <i className="pm-bar" style={{ background: it.color }} />}<span>{it.label}</span>{it.hint && <span className="pm-n">{it.hint}</span>}{it.badge && <span className="pm-badge">{it.badge}</span>}
    </button>
  );

  /** The entries of one level; depth 0 is the main list. */
  const entriesOf = (items: MenuEntry[], depth: number): React.ReactNode[] => items.map(e => e.kind === 'head' ? (
    <li key={'h-' + e.key} role="presentation" className="pm-head" style={e.color ? { '--hc': e.color } as React.CSSProperties : undefined}
      onPointerEnter={p => { if (p.pointerType === 'mouse') openAt(depth, null); }}>
      {e.label}
    </li>
  ) : e.kind === 'sub' ? (
    <li key={e.key} role="none" className={'pm-cat' + (e.sep ? ' pm-sep' : '') + (isOpen(depth, e.key) ? ' open' : '')}
      onPointerEnter={p => { if (p.pointerType === 'mouse' && !isOpen(depth, e.key)) openAt(depth, e.key, p.currentTarget.firstElementChild!); }}>
      <button role="menuitem" aria-haspopup="menu" aria-expanded={isOpen(depth, e.key)} {...tipOf(e)}
        onClick={b => openAt(depth, isOpen(depth, e.key) ? null : e.key, b.currentTarget)}
        onKeyDown={k => {
          if (k.key === 'ArrowRight') openAt(depth, e.key, k.currentTarget);
          if (k.key === 'ArrowLeft') openAt(depth, null);
        }}>
        {e.color && <i className="pm-bar" style={{ background: e.color }} />}<span>{e.show ?? e.label}</span>{e.badge && <span className="pm-badge">{e.badge}</span>}<span className="pm-n">{choosable(e.items).length}</span><span className="pm-arrow">▸</span>
      </button>
      {narrow && isOpen(depth, e.key) && subList(e, depth)}
    </li>
  ) : (
    <li key={e.key} role="none" className={e.sep ? 'pm-sep' : undefined}
      onPointerEnter={p => { if (p.pointerType === 'mouse') openAt(depth, null); }}>
      {item(e)}
    </li>
  ));

  /** The list of sub-menu e, opened from level depth: inline, or as a flyout beside its entry. */
  function subList(e: MenuSub, depth: number) {
    return (
      <ul key={'fly-' + depth} className="pm-sub" role="menu" aria-label={e.label}
        style={narrow ? undefined : flyoutStyle(path[depth].rect, e.items.length)}>
        {e.items.length === 0 && e.empty && <li role="none" className="pm-empty">{e.empty}</li>}
        {entriesOf(e.items, depth + 1)}
      </ul>
    );
  }

  // While the search box holds text, the menu shows the results instead of its entries
  const q = query.trim();
  const shown = list && search && q ? search.find(q) : list;

  /** The open flyouts, one per level of path, each found among the entries of the level before. */
  const flyouts: React.ReactNode[] = [];
  if (shown && !narrow) {
    let items: MenuEntry[] = shown;
    for (let d = 0; d < path.length; d++) {
      const sub = items.find((e): e is MenuSub => e.kind === 'sub' && e.key === path[d].key);
      if (!sub) break;
      flyouts.push(subList(sub, d));
      items = sub.items;
    }
  }

  /** Enter picks the first result; the arrows move into the list. */
  const searchKey = (e: React.KeyboardEvent) => {
    const first = shown?.find((x): x is MenuItem => x.kind === undefined || x.kind === 'item');
    if (e.key === 'Enter' && first) { e.preventDefault(); choose(first); }
    else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); focusEntry(root.current!, e.key === 'ArrowDown' ? 1 : -1); }
  };

  return (
    <div className="pmenu" ref={root}>
      <button className={buttonClass} aria-haspopup="menu" aria-expanded={open} title={title}
        onClick={() => (open ? close() : (setList(entries()), setPath([])))}>
        {button}<span className="pm-caret">▾</span>
      </button>
      {shown && (
        <ul className="pm-list" role="menu" aria-label={label} onKeyDown={e => {
          if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && e.target !== searchBox.current) { e.preventDefault(); focusEntry(e.currentTarget, e.key === 'ArrowDown' ? 1 : -1); }
        }}>
          {search && (
            <li role="none" className="pm-searchrow">
              <input ref={searchBox} className="pm-search" type="search" value={query} placeholder={search.placeholder}
                aria-label={search.placeholder} enterKeyHint="go" onChange={e => { setQuery(e.target.value); setPath([]); }} onKeyDown={searchKey} />
            </li>
          )}
          {shown.length === 0 && q && <li role="none" className="pm-empty">{search?.empty}</li>}
          {entriesOf(shown, 0)}
        </ul>
      )}
      {flyouts}
    </div>
  );
}
