// The module menu: opened by right-clicking a module's name, or holding a finger on it. It copies,
// pastes, duplicates, selects and removes modules. Drawn at the pointer, on top of everything. The
// cable menu uses it too, with its colour swatches as extra content.
import { Fragment, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { CONTROLS, moveByKey } from './menuKeys';
import { useLatest } from './hooks';
import { useShortcuts } from './shortcuts';
import { editsFirst } from './menuOrder';
import { flyoutStyle, MenuLists, NARROW, ROW, type MenuContent, type MenuItem } from './menuLists';

/** One menu entry. */
export interface ModMenuItem {
  label: string;
  /** Keyboard shortcut shown at the right. */
  keys?: string;
  disabled?: boolean;
  /** Draws a separator above the entry. */
  sep?: boolean;
  /** Whether it is the one chosen, for entries of which one is. */
  checked?: boolean;
  /** More about it, as a tooltip. */
  tip?: string;
  /** A menu that the entry opens beside it, in place of doing something: its entries do. */
  child?: MenuChild;
  /** Entries of the menu that are in a sub-menu of this one, by what they are about: see subMenu. */
  items?: readonly GroupedItem[];
  /** What the entry does, passed to onPick. Those named as in menuOrder.ts, such as copy and remove, come first in every menu. */
  act: string;
}

/** An entry in a sub-menu made by subMenu, which opens no further one. */
export type GroupedItem = Omit<ModMenuItem, 'child' | 'items'>;

/** Entries that belong together, as one entry that opens them beside it. One alone stays as it is, and none is nothing. */
export const subMenu = (act: string, label: string, items: readonly GroupedItem[]): ModMenuItem[] => (items.length < 2 ? [...items] : [{ act, label, items }]);

/** The entries of a sub-menu as those of a menu list, which draws its lines under entries and not over them. */
const listed = (items: readonly GroupedItem[], onPick: (act: string) => void): MenuItem[] => items.map((it, i) => ({
  key: it.act, label: it.label, keys: it.keys, title: it.tip, tipTitle: it.tip && it.label, cur: it.checked, disabled: it.disabled, sep: items[i + 1]?.sep, onSelect: () => onPick(it.act),
}));

/** Height of an entry on a touch screen, in pixels, as in 04-menus.css. */
const TOUCH_ROW = 40;

/** The entries grouped under an entry, beside it at rect, or under it on a narrow screen. focus: goes to the first one, when opened with the keyboard. */
function GroupMenu({ items, label, rect, focus, onPick, onClose }: { items: readonly GroupedItem[]; label: string; rect: DOMRect; focus: boolean; onPick(act: string): void; onClose(): void }) {
  const inline = matchMedia(NARROW).matches;
  return (
    <div className={'tools modmenu-child modmenu-group' + (inline ? '' : ' pm-over')}>
      <MenuLists label={label} entries={listed(items, onPick)} start={focus ? 'keys' : undefined} className="pm-sub" style={inline ? undefined : flyoutStyle(rect, items.length * (matchMedia('(hover: none)').matches ? TOUCH_ROW / ROW : 1))} onChoose={it => { onClose(); it.onSelect(); }} />
    </div>
  );
}

/** A menu opened from an entry. read: what is in it, asked as it opens and after each change. */
export interface MenuChild { read(): MenuContent; onChange(cb: () => void): () => void }

/** The child menu of the entry `label`, beside it at rect, or under it on a narrow screen. focus: goes to its first entry, when opened with the keyboard. */
function ChildMenu({ child, label, rect, focus, onClose }: { child: MenuChild; label: string; rect: DOMRect; focus: boolean; onClose(): void }) {
  const [content, setContent] = useState(() => child.read());
  const latest = useLatest(child);
  useEffect(() => latest.current.onChange(() => setContent(latest.current.read())), [latest]);
  const inline = matchMedia(NARROW).matches, n = content.entries.length + (content.search ? 1 : 0);
  return (
    <div className={'tools modmenu-child' + (inline ? '' : ' pm-over')}>
      <MenuLists label={label} {...content} start={focus ? 'keys' : undefined} className="pm-sub" style={inline ? undefined : flyoutStyle(rect, n)} onChoose={it => { onClose(); it.onSelect(); }} />
    </div>
  );
}

/** The menu at screen point (x, y), with a heading; closes on Escape, an outside press, or after an entry is picked. The arrow keys move in it (menuKeys.ts). */
export function ModuleMenu({ x, y, title, color, purpose, items, onPick, onClose, children }: {
  x: number; y: number; title: string;
  /** The module's family colour, as a bar before the title; left out for several modules. */
  color?: string;
  /** What the module is for, as the title's tooltip; left out for several modules. */
  purpose?: string;
  items: ModMenuItem[]; onPick(act: string): void; onClose(): void;
  /** Extra content before the entries, but after those that copy, paste, duplicate and remove. */
  children?: React.ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  /** What had the keyboard before the menu, and has it again after Esc. */
  const [before] = useState(() => document.activeElement as HTMLElement | null);
  const [pos, setPos] = useState({ left: x, top: y });
  /** The entry whose child is open, and where it is. */
  const [open, setOpen] = useState<{ act: string; rect: DOMRect; focus: boolean } | null>(null);
  const openChild = (act: string, el: Element, focus = false) => { if (open?.act !== act || focus) setOpen({ act, rect: el.getBoundingClientRect(), focus }); };
  const opens = (it: ModMenuItem) => !!(it.child || it.items);

  // Keep the whole menu on screen, also when what is in it grows. One that shrinks stays where it is
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const put = (from: { left: number; top: number }) => {
      const r = el.getBoundingClientRect(), m = 8;
      const left = Math.max(m, Math.min(from.left, innerWidth - r.width - m)), top = Math.max(m, Math.min(from.top, innerHeight - r.height - m));
      return left === from.left && top === from.top ? from : { left, top };
    };
    setPos(put({ left: x, top: y }));
    const watch = new ResizeObserver(() => setPos(put));
    watch.observe(el);
    return () => watch.disconnect();
  }, [x, y]);

  useEffect(() => {
    const down = (e: PointerEvent) => { if (!ref.current?.contains(e.target as Node)) onClose(); };
    // Before a dialog that the menu is over, which leaves alone a key already dealt with
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.preventDefault(); onClose(); before?.focus?.({ preventScroll: true }); } };
    // Listen from the next frame, so the press that opened the menu does not close it
    const t = requestAnimationFrame(() => addEventListener('pointerdown', down, true));
    addEventListener('keydown', key, true);
    addEventListener('blur', onClose);
    return () => {
      cancelAnimationFrame(t);
      removeEventListener('pointerdown', down, true);
      removeEventListener('keydown', key, true);
      removeEventListener('blur', onClose);
    };
  }, [onClose, before]);

  useEffect(() => { ref.current?.querySelector<HTMLButtonElement>('button:not(:disabled)')?.focus(); }, []);

  const shortcut = useShortcuts();
  const { edits, rest } = editsFirst(items);
  const entry = (it: ModMenuItem) => (
    <Fragment key={it.label}>
      <button role={it.checked === undefined ? 'menuitem' : 'menuitemradio'} aria-checked={it.checked} className={it.sep ? 'sep' : undefined} disabled={it.disabled}
        data-tip={it.tip} data-tip-title={it.tip && it.label} data-tip-side="right"
        {...(opens(it) ? { 'aria-haspopup': 'menu', 'aria-expanded': open?.act === it.act } : {})}
        onPointerMove={e => { if (e.pointerType === 'mouse') { if (opens(it)) openChild(it.act, e.currentTarget); else setOpen(null); } }}
        onKeyDown={e => { if (opens(it) && e.key === 'ArrowRight') { e.preventDefault(); openChild(it.act, e.currentTarget, true); } }}
        onClick={e => {
          if (!opens(it)) { onClose(); onPick(it.act); return; }
          // On a narrow screen it folds out under the entry, and in again
          if (open?.act === it.act && matchMedia(NARROW).matches) setOpen(null); else openChild(it.act, e.currentTarget, e.detail === 0);
        }}>
        <span>{it.label}</span>{it.checked && <i className="modmenu-on" aria-hidden="true">✓</i>}{shortcut(it.keys) && <kbd>{shortcut(it.keys)}</kbd>}{opens(it) && <span className="pm-arrow">▸</span>}
      </button>
      {opens(it) && open?.act === it.act && (
        <div className="modmenu-childbox" onKeyDown={e => {
          // From the first list, Left goes back to the entry; in the search box it moves the cursor
          const at = e.target as HTMLElement;
          if (e.key !== 'ArrowLeft' || at.matches('input') || at.closest('[role=menu]') !== e.currentTarget.querySelector('[role=menu]') || at.getAttribute('aria-expanded') === 'true') return;
          setOpen(null);
          (e.currentTarget.previousElementSibling as HTMLElement).focus();
        }}>{it.items ? <GroupMenu items={it.items} label={it.label} rect={open.rect} focus={open.focus} onPick={onPick} onClose={onClose} />
          : <ChildMenu child={it.child!} label={it.label} rect={open.rect} focus={open.focus} onClose={onClose} />}</div>
      )}
    </Fragment>
  );

  return createPortal(
    <div className={'modmenu' + (open ? ' childopen' : '')} ref={ref} role="menu" aria-label={title} style={pos} onContextMenu={e => e.preventDefault()}
      onKeyDown={e => { if (moveByKey(e, CONTROLS)) setOpen(null); }}
      onScroll={() => { if (open && !matchMedia(NARROW).matches) setOpen(null); /* a sub-menu would stay behind its entry */ }}>
      <div className="modmenu-title" data-tip={purpose} data-tip-title={purpose && title} data-tip-side="right">{color && <i className="pm-bar" style={{ background: color }} />}{title}</div>
      {edits.map(entry)}
      {edits.length > 0 && (children || rest.length > 0) && <hr />}
      {children}
      {rest.map((it, i) => entry(i || children || !edits.length ? it : { ...it, sep: false }))}
    </div>,
    document.body,
  );
}
