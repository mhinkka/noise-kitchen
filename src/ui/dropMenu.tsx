// A toolbar dropdown menu: a button opening a list of items, where an item can open a sub-menu, and
// sub-menus can hold further sub-menus. Sub-menus are flyouts beside their entry (or inline on a
// narrow screen). A menu or sub-menu can have a search box. Used by the Instrument and Song menus, and the Welcome dialog.
//
// Flyouts are drawn as siblings of the main list, not inside the list they open from: a long list
// scrolls, and Safari on iPad clips everything inside a scrolling element, even fixed-position flyouts.
import { useContext, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { ModuleUse } from '../core/instrumentInfo';
import type { InstrumentUse } from '../core/songInstruments';
import { TIP_MODULES, tipModules } from './moduleChips';
import { TIP_INSTRUMENTS, tipInstruments } from './instrumentChips';
import { DeleteButton, type MenuRemove } from './deleteButton';
import { TIP_HOLD } from './holdTip';
import { useLatest } from './hooks';
import { subscribeSaved } from './savedChanges';
import { TIP_MARKDOWN } from './tooltip';
import { ToolsMenuClose } from './toolsMenu';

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
  /** A short line under the tooltip's heading, such as an instrument's General MIDI program. */
  subtitle?: string;
  /** On a touch screen, a long press opens the tooltip instead of choosing the entry (see holdTip.ts). */
  holdTip?: boolean;
  /** The tooltip text is Markdown, such as an instrument's description. */
  markdown?: boolean;
  /** Marks the current choice. */
  cur?: boolean;
  /** For an entry that is a switch: whether it is on. Draws a light before the label. */
  on?: boolean;
  /** Draws a separator below the entry. */
  sep?: boolean;
  /** Draws a bar of this colour before the label: a module's family colour. */
  color?: string;
  /** Modules shown in the tooltip under the text, each in its family's colour, such as those an instrument uses. */
  modules?: readonly ModuleUse[];
  /** Instruments shown in the tooltip, such as a song's, each with a tooltip of its own. */
  instruments?: readonly InstrumentUse[];
  /** In a palette (see palette.tsx), a star button at the right edge, for marking the entry a favourite. */
  star?: MenuStar;
  /** A button beside the entry that deletes what it stands for, saved in this browser. */
  remove?: MenuRemove;
  onSelect(): void;
}

/** An entry's star: whether it is on, and what pressing it does. */
export interface MenuStar { on: boolean; label: string; toggle(): void }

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
  /** A search box at the top of the sub-menu, filtering its entries as the main menu's does. */
  search?: MenuSearch;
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
/** Below this width, sub-menus open inline under their entry instead of as flyouts, and palettes lie over their view. */
export const NARROW = '(max-width: 700px)';

/** Height of one menu entry, in pixels, for estimating a flyout's height before it is drawn. */
const ROW = 34;

/** What a tooltip shows, and how it opens: the tooltip fields of a menu entry. */
export type TipSource = Pick<MenuItem, 'title' | 'tipTitle' | 'subtitle' | 'modules' | 'instruments' | 'holdTip' | 'markdown'>;

/**
 * The page tooltip's attributes for tip (see Tooltip), or none when it has nothing to show. side places
 * it beside its control, as for menu entries; without it, the tooltip goes below or above.
 */
export function tipAttrs(tip: TipSource, side?: 'left' | 'right') {
  const mods = tip.modules?.length ? tip.modules : null, insts = tip.instruments?.length ? tip.instruments : null;
  return tip.title || tip.subtitle || mods || insts ? {
    'data-tip': tip.title ?? '', 'data-tip-title': tip.tipTitle, 'data-tip-side': side, 'data-tip-sub': tip.subtitle,
    ...(mods ? { [TIP_MODULES]: tipModules(mods) } : {}),
    ...(insts ? { [TIP_INSTRUMENTS]: tipInstruments(insts) } : {}),
    ...(tip.holdTip ? { [TIP_HOLD]: '' } : {}),
    ...(tip.markdown ? { [TIP_MARKDOWN]: '' } : {}),
  } : {};
}

/**
 * A menu entry's tooltip, placed beside the menu so it hides no entries: to the right, or to the left
 * for an entry whose sub-menu opens on the right.
 */
const tipOf = (e: MenuItem | MenuSub) =>
  tipAttrs(e.kind === 'sub' ? { title: e.title, tipTitle: e.tipTitle } : e, e.kind === 'sub' ? 'left' : 'right');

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

/**
 * Places the main list, of n entries, over the page: under its button at r and at least as wide, moved up over the button
 * where there is no room below. The place does not change while a search changes how many entries there are.
 */
function overPageStyle(r: DOMRect, n: number): React.CSSProperties {
  const h = window.innerHeight, top = Math.max(EDGE, Math.min(r.bottom + 4, h - EDGE - (n * ROW + 10)));
  return { position: 'fixed', top, left: r.left, minWidth: r.width, maxWidth: window.innerWidth - r.left - EDGE, maxHeight: h - top - EDGE, overflowY: 'auto' };
}

/** Moves keyboard focus to the next (step 1) or previous (−1) entry inside root, wrapping around. which: what counts as one. */
export function focusEntry(root: HTMLElement, step: number, which = 'input.pm-search, [role^=menuitem]') {
  const all = [...root.querySelectorAll<HTMLElement>(which)];
  const i = all.indexOf(document.activeElement as HTMLElement);
  all[(i + step + all.length) % all.length]?.focus();
}

/** The search text of each menu level that has a search box, by level key (ROOT for the main list). */
type Searches = Readonly<Record<string, string>>;
/** The main list's key among the levels. */
const ROOT = '';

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
  const [searches, setSearches] = useState<Searches>({});
  // Keys of the open sub-menus, one per level, and where each one's entry is on screen
  const [path, setPath] = useState<{ key: string; rect: DOMRect }[]>([]);
  /** Where the button was when the menu opened. */
  const [from, setFrom] = useState<DOMRect | null>(null);
  const root = useRef<HTMLDivElement>(null);
  /** The lists, while they are drawn over the page. */
  const over = useRef<HTMLDivElement>(null);
  const open = list !== null;
  const close = () => { setList(null); setPath([]); setSearches({}); };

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

  /** Opens sub-menu key at level depth (closing deeper ones), or only closes deeper ones when key is null. */
  const openAt = (depth: number, key: string | null, el?: Element) => {
    const next = key && el ? [...path.slice(0, depth), { key, rect: el.getBoundingClientRect() }] : path.slice(0, depth);
    setPath(next);
    // A sub-menu's search is forgotten once the sub-menu closes
    const kept = Object.keys(searches).filter(k => k === ROOT || next.some(x => x.key === k));
    if (kept.length !== Object.keys(searches).length) setSearches(Object.fromEntries(kept.map(k => [k, searches[k]])));
  };
  const isOpen = (depth: number, key: string) => path[depth]?.key === key;

  /** What a level shows now: its search results while its search box holds text, else its entries. */
  const shownOf = (key: string, items: MenuEntry[], find?: MenuSearch) => {
    const text = (searches[key] ?? '').trim();
    return find && text ? find.find(text) : items;
  };
  const itemsOf = (e: MenuSub) => shownOf(e.key, e.items, e.search);

  const choose = (it: MenuItem) => { close(); closeTools?.(); it.onSelect(); };
  // On a narrow screen sub-menus open inline, inside their entry; otherwise as flyouts beside it
  const narrow = open && window.matchMedia(NARROW).matches;
  const item = (it: MenuItem) => (
    <button {...(it.on === undefined ? { role: 'menuitem' } : { role: 'menuitemcheckbox', 'aria-checked': it.on })} {...tipOf(it)} className={it.cur ? 'cur' : undefined} onClick={() => choose(it)}>
      {it.on !== undefined && <i className={'swled pm-led' + (it.on ? ' on' : '')} />}{it.color && <i className="pm-bar" style={{ background: it.color }} />}<span>{it.label}</span>{it.hint && <span className="pm-n">{it.hint}</span>}{it.badge && <span className="pm-badge">{it.badge}</span>}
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
    <li key={e.key} role="none" className={[e.sep && 'pm-sep', e.remove && 'pm-own'].filter(Boolean).join(' ') || undefined}
      onPointerEnter={p => { if (p.pointerType === 'mouse') openAt(depth, null); }}>
      {item(e)}
      {e.remove && <DeleteButton remove={e.remove} />}
    </li>
  ));

  /**
   * One level of the menu, the main list or a sub-menu: its search box if it has one, then its entries
   * (or search results) at depth. key names the level in searches; empty is shown while it has no entries.
   */
  function level({ key, label: name, items, find, empty, depth, className, style }: {
    key: string; label: string; items: MenuEntry[]; find?: MenuSearch; empty?: string; depth: number;
    className: string; style?: React.CSSProperties;
  }) {
    const text = searches[key] ?? '', shown = shownOf(key, items, find);
    /** Enter picks the first result, or opens it when it is a sub-menu; the arrows move into the list. */
    const searchKey = (k: React.KeyboardEvent<HTMLInputElement>) => {
      const first = choosable(shown)[0], list = k.currentTarget.closest('ul')!;
      if (k.key === 'Enter' && first) {
        k.preventDefault();
        if (first.kind === 'sub') openAt(depth, first.key, list.querySelector('.pm-cat [role=menuitem]')!);
        else choose(first);
      } else if (k.key === 'ArrowDown' || k.key === 'ArrowUp') { k.preventDefault(); focusEntry(list, k.key === 'ArrowDown' ? 1 : -1); }
    };
    return (
      <ul key={'level-' + depth} className={className} role="menu" aria-label={name} style={style} onKeyDown={k => {
        if ((k.key === 'ArrowDown' || k.key === 'ArrowUp') && !(k.target as Element).matches('input')) { k.preventDefault(); focusEntry(k.currentTarget, k.key === 'ArrowDown' ? 1 : -1); }
      }}>
        {find && (
          <li role="none" className="pm-searchrow">
            {/* With a mouse or trackpad the box takes the typing at once. Touch screens wait for a tap on
                it, so the on-screen keyboard does not cover the menu. */}
            <input className="pm-search" type="search" value={text} placeholder={find.placeholder} aria-label={find.placeholder}
              enterKeyHint="go" autoFocus={window.matchMedia('(pointer: fine)').matches} onKeyDown={searchKey}
              onChange={c => { setSearches({ ...searches, [key]: c.target.value }); setPath(p => p.slice(0, depth)); }} />
          </li>
        )}
        {shown.length === 0 && (text.trim() ? find?.empty : empty) && <li role="none" className="pm-empty">{text.trim() ? find?.empty : empty}</li>}
        {entriesOf(shown, depth)}
      </ul>
    );
  }

  /** The list of sub-menu e, opened from level depth: inline, or as a flyout beside its entry. */
  const subList = (e: MenuSub, depth: number) => level({
    key: e.key, label: e.label, items: e.items, find: e.search, empty: e.empty, depth: depth + 1, className: 'pm-sub',
    style: narrow ? undefined : flyoutStyle(path[depth].rect, itemsOf(e).length + (e.search ? 1 : 0)),
  });

  /** The open flyouts, one per level of path, each found among the entries of the level before. */
  const flyouts: React.ReactNode[] = [];
  if (list && !narrow) {
    let items = shownOf(ROOT, list, search);
    for (let d = 0; d < path.length; d++) {
      const sub = items.find((e): e is MenuSub => e.kind === 'sub' && e.key === path[d].key);
      if (!sub) break;
      flyouts.push(subList(sub, d));
      items = itemsOf(sub);
    }
  }

  const main = list && level({
    key: ROOT, label, items: list, find: search, depth: 0, className: 'pm-list',
    style: overPage && from ? overPageStyle(from, list.length + (search ? 1 : 0)) : undefined,
  });

  return (
    <div className="pmenu" ref={root}>
      <button className={buttonClass} aria-label={buttonLabel} aria-haspopup="menu" aria-expanded={open} {...(buttonTip ? (open ? {} : tipAttrs(buttonTip)) : { title })}
        onClick={e => (open ? close() : (setFrom(e.currentTarget.getBoundingClientRect()), setList(entries()), setPath([])))}>
        {button}<span className="pm-caret">▾</span>
      </button>
      {overPage ? list && createPortal(<div className="tools pm-over" ref={over}>{main}{flyouts}</div>, document.body) : <>{main}{flyouts}</>}
    </div>
  );
}
