// The lists of a menu: its entries, where one can open a sub-menu, and sub-menus can hold further sub-menus. Sub-menus are flyouts beside their
// entry (or inline on a narrow screen). A menu or sub-menu can have a search box. Drawn by a dropdown (dropMenu.tsx) or as the child of an entry
// of a context menu (moduleMenu.tsx); a palette (palette.tsx) draws entries of the same kind.
//
// Flyouts are drawn as siblings of the main list, not inside the list they open from: a long list
// scrolls, and Safari on iPad clips everything inside a scrolling element, even fixed-position flyouts.
import { useEffect, useRef, useState } from 'react';
import type { ModuleUse } from '../core/instrumentInfo';
import type { InstrumentUse } from '../core/songInstruments';
import { TIP_MODULES, tipModules } from './moduleChips';
import { TIP_INSTRUMENTS, tipInstruments } from './instrumentChips';
import { TIP_OPENS, tipOpens, type TipOpens } from './properties/tipOpens';
import { controlSize } from './controlSize';
import { DeleteButton, type MenuRemove } from './deleteButton';
import { TIP_HOLD } from './holdTip';
import { focusFirst, moveByKey } from './menuKeys';
import { useShortcuts } from './shortcuts';
import { headingColor, useTheme } from './themes';
import { TIP_MARKDOWN } from './tooltip';

/** An entry that does something when chosen. */
export interface MenuItem {
  kind?: 'item';
  key: string;
  label: React.ReactNode;
  /** Short text at the right edge, such as a length. */
  hint?: string;
  /** Its keyboard shortcut, written as on a PC (core/shortcuts.ts), at the right edge too. */
  keys?: string;
  /** A small rounded badge at the right edge, such as how many of a module the rack holds. */
  badge?: string;
  /** Tooltip text, shown beside the menu. */
  title?: string;
  /** Tooltip heading; without it the tooltip has none. */
  tipTitle?: string;
  /** A short line under the tooltip's heading, such as an instrument's General MIDI program. */
  subtitle?: string;
  /** The category of what the tooltip is about, shown under its heading in that category's colour. */
  category?: { name: string; color: string };
  /** On a touch screen, a long press opens the tooltip instead of choosing the entry (see holdTip.ts). */
  holdTip?: boolean;
  /** The tooltip text is Markdown, such as an instrument's description. */
  markdown?: boolean;
  /** What a click on the tooltip opens the properties of (see properties/tipOpens.ts). */
  opens?: TipOpens;
  /** Marks the current choice. */
  cur?: boolean;
  /** Cannot be chosen now. */
  disabled?: boolean;
  /** For an entry that is a switch: whether it is on. Draws a light before the label. */
  on?: boolean;
  /** Draws a separator below the entry. */
  sep?: boolean;
  /** In a palette (see palette.tsx), written as its headings are: it does something other than add one of the things listed. */
  action?: boolean;
  /** Belongs to no heading, though one comes before it: it stays when that is folded. */
  apart?: boolean;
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
  /** In a palette, where headings fold: it is open until folded, while others are folded until opened. */
  startsOpen?: boolean;
}

export type MenuEntry = MenuItem | MenuSub | MenuHeading;

/** The entries that can be chosen or opened, without headings. */
export const choosable = (items: MenuEntry[]) => items.filter((e): e is MenuItem | MenuSub => e.kind !== 'head');

/** Whether a heading is open. turned: the keys of the headings that are not as they started. */
export const isUnfolded = (e: MenuHeading, turned: ReadonlySet<string>) => turned.has(e.key) !== !!e.startsOpen;

/** The entries without those under a folded heading, which reach up to the next heading. The headings stay. turned: the keys of the headings that are not as they started. */
export function withoutFolded(items: readonly MenuEntry[], turned: ReadonlySet<string>): MenuEntry[] {
  let hidden = false;
  return items.filter(e => {
    if (e.kind === 'head') hidden = !isUnfolded(e, turned);
    else if (e.kind !== 'sub' && e.apart) hidden = false;
    return e.kind === 'head' || !hidden;
  });
}

/** How many things can be chosen under each heading, by its key; what is in a sub-menu counts one by one. */
export function countsUnder(items: readonly MenuEntry[]): Map<string, number> {
  const counts = new Map<string, number>();
  let key: string | undefined;
  for (const e of items) {
    if (e.kind === 'head') counts.set(key = e.key, 0);
    else if (e.kind !== 'sub' && e.apart) key = undefined;
    else if (key !== undefined) counts.set(key, counts.get(key)! + (e.kind === 'sub' ? choosable(e.items).length : 1));
  }
  return counts;
}

/** A search box at the top of a menu: while it holds text, the menu shows find()'s results instead. */
export interface MenuSearch {
  placeholder: string;
  /** The entries matching the query, best first. */
  find(query: string): MenuEntry[];
  /** Shown when nothing matches. */
  empty: string;
}

/** Entries as a group of their own, with a line under the last. */
export const asGroup = <T extends MenuEntry>(entries: T[]): T[] => entries.map((e, i) => (i === entries.length - 1 ? { ...e, sep: true } : e));

/** Gap between a flyout and the screen edge, in pixels. */
export const EDGE = 8;
/** Below this width, sub-menus open inline under their entry instead of as flyouts, and palettes lie over their view. */
export const NARROW = '(max-width: 700px)';

/** Height of one menu entry, in pixels, for estimating a flyout's height before it is drawn. */
export const ROW = 34;
/** The same at the size the controls have now. */
export const rowHeight = () => ROW * controlSize();

/** What a tooltip shows, and how it opens: the tooltip fields of a menu entry. */
export type TipSource = Pick<MenuItem, 'title' | 'tipTitle' | 'subtitle' | 'category' | 'modules' | 'instruments' | 'holdTip' | 'markdown' | 'opens'>;

/**
 * The page tooltip's attributes for tip (see Tooltip), or none when it has nothing to show. side places
 * it beside its control, as for menu entries; without it, the tooltip goes below or above.
 */
export function tipAttrs(tip: TipSource, side?: 'left' | 'right') {
  const mods = tip.modules?.length ? tip.modules : null, insts = tip.instruments?.length ? tip.instruments : null;
  return tip.title || tip.subtitle || tip.category || mods || insts ? {
    'data-tip': tip.title ?? '', 'data-tip-title': tip.tipTitle, 'data-tip-side': side, 'data-tip-sub': tip.subtitle,
    'data-tip-cat': tip.category?.name, 'data-tip-cat-color': tip.category?.color,
    ...(mods ? { [TIP_MODULES]: tipModules(mods) } : {}),
    ...(insts ? { [TIP_INSTRUMENTS]: tipInstruments(insts) } : {}),
    ...(tip.holdTip ? { [TIP_HOLD]: '' } : {}),
    ...(tip.markdown ? { [TIP_MARKDOWN]: '' } : {}),
    ...(tip.opens ? { [TIP_OPENS]: tipOpens(tip.opens) } : {}),
  } : {};
}

/**
 * A menu entry's tooltip, placed beside the menu so it hides no entries: to the right, or to the left
 * for an entry whose sub-menu opens on the right.
 */
const tipOf = (e: MenuItem | MenuSub) =>
  tipAttrs(e.kind === 'sub' ? { title: e.title, tipTitle: e.tipTitle } : e, e.kind === 'sub' ? 'left' : 'right');

/** Places a flyout of n entries beside the entry at rect: to its right (or left if there is no room), kept on screen. */
export function flyoutStyle(rect: DOMRect, n: number): React.CSSProperties {
  const h = window.innerHeight, height = Math.min(Math.max(1, n) * rowHeight() + 10, h - 2 * EDGE);
  // Open downwards from the entry, moving up only as far as needed to fit
  const top = Math.max(EDGE, Math.min(rect.top - 5, h - EDGE - height));
  const side: React.CSSProperties = rect.right + 2 + 200 <= window.innerWidth - EDGE
    ? { left: rect.right + 2 }
    : { left: 'auto', right: Math.max(EDGE, window.innerWidth - rect.left + 2) };
  return { position: 'fixed', top, maxHeight: h - top - EDGE, ...side };
}

/** The search text of each menu level that has a search box, by level key (ROOT for the main list). */
type Searches = Readonly<Record<string, string>>;
/** The main list's key among the levels. */
const ROOT = '';

/** What a menu shows, as read when it opens. search: a search box at its top. */
export interface MenuContent { entries: MenuEntry[]; search?: MenuSearch }

/**
 * The main list and the sub-menus open from it. className and style place the main list; onChoose is told of the entry chosen, and does it. Up and
 * down arrows move between entries, right goes into a sub-menu and left out of it. Enter in a search box picks the first result, or opens it when it is a sub-menu.
 * start: how the menu was opened, if its first entry should have the keyboard at once.
 */
export function MenuLists({ label, entries: list, search, className, style, start, onChoose: choose }: MenuContent & {
  label: string; start?: 'keys' | 'pointer'; className: string; style?: React.CSSProperties; onChoose(it: MenuItem): void;
}) {
  const [searches, setSearches] = useState<Searches>({}), theme = useTheme();
  // Keys of the open sub-menus, one per level, and each one's entry and where that is on screen
  const [path, setPath] = useState<{ key: string; entry: HTMLElement; rect: DOMRect }[]>([]);
  /** The list of each level in the page, and whether the one opened last is to have the keyboard. */
  const lists = useRef<(HTMLUListElement | null)[]>([]), entering = useRef(false);
  useEffect(() => { if (start && lists.current[0]) focusFirst(lists.current[0], start === 'keys'); }, [start]);
  useEffect(() => {
    const list = lists.current[path.length];
    if (entering.current && list) focusFirst(list, true);
    entering.current = false;
  }, [path]);

  /** Opens sub-menu key at level depth (closing deeper ones), or only closes deeper ones when key is null. */
  const openAt = (depth: number, key: string | null, el?: HTMLElement) => {
    const next = key && el ? [...path.slice(0, depth), { key, entry: el, rect: el.getBoundingClientRect() }] : path.slice(0, depth);
    setPath(next);
    // A sub-menu's search is forgotten once the sub-menu closes
    const kept = Object.keys(searches).filter(k => k === ROOT || next.some(x => x.key === k));
    if (kept.length !== Object.keys(searches).length) setSearches(Object.fromEntries(kept.map(k => [k, searches[k]])));
  };
  const isOpen = (depth: number, key: string) => path[depth]?.key === key;
  /** Opens sub-menu key and gives it the keyboard. */
  const enter = (depth: number, key: string, el: HTMLElement) => { entering.current = true; openAt(depth, key, el); };
  /** Closes the sub-menu at depth, and goes back to its entry. */
  const leave = (depth: number) => { path[depth - 1].entry.focus(); openAt(depth - 1, null); };
  /**
   * What the mouse does over an entry: opens its sub-menu, if it has one, and closes others. Goes by movement, as a list that scrolls under a mouse
   * at rest, for the keyboard, enters entries too.
   */
  const hover = (depth: number, key: string | null) => (p: React.PointerEvent<HTMLElement>) => {
    if (p.pointerType === 'mouse' && (key ? !isOpen(depth, key) : path.length > depth)) openAt(depth, key, p.currentTarget.firstElementChild as HTMLElement);
  };

  /** What a level shows now: its search results while its search box holds text, else its entries. */
  const shownOf = (key: string, items: MenuEntry[], find?: MenuSearch) => {
    const text = (searches[key] ?? '').trim();
    return find && text ? find.find(text) : items;
  };
  const itemsOf = (e: MenuSub) => shownOf(e.key, e.items, e.search);

  // On a narrow screen sub-menus open inline, inside their entry; otherwise as flyouts beside it
  const narrow = window.matchMedia(NARROW).matches;
  const shortcut = useShortcuts();
  const item = (it: MenuItem) => (
    <button {...(it.on === undefined ? { role: 'menuitem' } : { role: 'menuitemcheckbox', 'aria-checked': it.on })} {...tipOf(it)} className={it.cur ? 'cur' : undefined} disabled={it.disabled} onClick={() => choose(it)}>
      {it.on !== undefined && <i className={'swled pm-led' + (it.on ? ' on' : '')} />}{it.color && <i className="pm-bar" style={{ background: it.color }} />}<span>{it.label}</span>{(it.hint ?? shortcut(it.keys)) && <span className="pm-n">{it.hint ?? shortcut(it.keys)}</span>}{it.badge && <span className="pm-badge">{it.badge}</span>}
    </button>
  );

  /** The entries of one level; depth 0 is the main list. */
  const entriesOf = (items: MenuEntry[], depth: number): React.ReactNode[] => items.map(e => e.kind === 'head' ? (
    <li key={'h-' + e.key} role="presentation" className="pm-head" style={headingColor(e.color, theme)}
      onPointerMove={hover(depth, null)}>
      {e.label}
    </li>
  ) : e.kind === 'sub' ? (
    <li key={e.key} role="none" className={'pm-cat' + (e.sep ? ' pm-sep' : '') + (isOpen(depth, e.key) ? ' open' : '')}
      onPointerMove={hover(depth, e.key)}>
      <button role="menuitem" aria-haspopup="menu" aria-expanded={isOpen(depth, e.key)} {...tipOf(e)}
        onClick={b => { if (b.detail === 0) enter(depth, e.key, b.currentTarget); else openAt(depth, isOpen(depth, e.key) ? null : e.key, b.currentTarget); }}
        onKeyDown={k => {
          if (k.key === 'ArrowRight') { k.preventDefault(); enter(depth, e.key, k.currentTarget); }
          if (k.key === 'ArrowLeft' && isOpen(depth, e.key)) { k.preventDefault(); openAt(depth, null); }
        }}>
        {e.color && <i className="pm-bar" style={{ background: e.color }} />}<span>{e.show ?? e.label}</span>{e.badge && <span className="pm-badge">{e.badge}</span>}<span className="pm-n">{choosable(e.items).length}</span><span className="pm-arrow">▸</span>
      </button>
      {narrow && isOpen(depth, e.key) && subList(e, depth)}
    </li>
  ) : (
    <li key={e.key} role="none" className={[e.sep && 'pm-sep', e.remove && 'pm-own'].filter(Boolean).join(' ') || undefined}
      onPointerMove={hover(depth, null)}>
      {item(e)}
      {e.remove && <DeleteButton remove={e.remove} />}
    </li>
  ));

  /**
   * One level of the menu, the main list or a sub-menu: its search box if it has one, then its entries
   * (or search results) at depth. key names the level in searches; empty is shown while it has no entries.
   */
  function level({ key, label: name, items, find, empty, depth, className: listClass, style: place }: {
    key: string; label: string; items: MenuEntry[]; find?: MenuSearch; empty?: string; depth: number;
    className: string; style?: React.CSSProperties;
  }) {
    const text = searches[key] ?? '', shown = shownOf(key, items, find);
    /** Enter picks the first result, or opens it when it is a sub-menu. */
    const searchKey = (k: React.KeyboardEvent<HTMLInputElement>) => {
      const first = choosable(shown)[0], list = k.currentTarget.closest('ul')!;
      if (k.key === 'Enter' && first) {
        k.preventDefault();
        if (first.kind === 'sub') enter(depth, first.key, list.querySelector<HTMLElement>('.pm-cat [role=menuitem]')!);
        else choose(first);
      }
    };
    return (
      <ul key={'level-' + depth} className={listClass} role="menu" aria-label={name} style={place} ref={el => { lists.current[depth] = el; }} onKeyDown={k => {
        // On a narrow screen a sub-menu is inside the list it opens from, which has the key next
        if (moveByKey(k)) { if (!narrow && path.length > depth) openAt(depth, null); return; }
        const at = k.target as HTMLElement;
        if (k.key === 'ArrowLeft' && depth > 0 && !k.isDefaultPrevented() && !(at instanceof HTMLInputElement && at.value)) { k.preventDefault(); leave(depth); }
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
  if (!narrow) {
    let items = shownOf(ROOT, list, search);
    for (let d = 0; d < path.length; d++) {
      const sub = items.find((e): e is MenuSub => e.kind === 'sub' && e.key === path[d].key);
      if (!sub) break;
      flyouts.push(subList(sub, d));
      items = itemsOf(sub);
    }
  }

  return <>{level({ key: ROOT, label, items: list, find: search, depth: 0, className, style })}{flyouts}</>;
}
