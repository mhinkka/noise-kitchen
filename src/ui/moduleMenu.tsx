// The module menu: opened by right-clicking a module's name, or holding a finger on it. It copies,
// pastes, duplicates, selects and removes modules. Drawn at the pointer, on top of everything. The
// cable menu uses it too, with its colour swatches as extra content.
import { Fragment, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useLatest } from './hooks';
import { editsFirst } from './menuOrder';
import { flyoutStyle, MenuLists, NARROW, type MenuContent } from './menuLists';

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
  /** What the entry does, passed to onPick. Those named as in menuOrder.ts, such as copy and remove, come first in every menu. */
  act: string;
}

/** A menu opened from an entry. read: what is in it, asked as it opens and after each change. */
export interface MenuChild { read(): MenuContent; onChange(cb: () => void): () => void }

/** The child menu of the entry `label`, beside it at rect, or under it on a narrow screen. */
function ChildMenu({ child, label, rect, onClose }: { child: MenuChild; label: string; rect: DOMRect; onClose(): void }) {
  const [content, setContent] = useState(() => child.read());
  const latest = useLatest(child);
  useEffect(() => latest.current.onChange(() => setContent(latest.current.read())), [latest]);
  const inline = matchMedia(NARROW).matches, n = content.entries.length + (content.search ? 1 : 0);
  return (
    <div className={'tools modmenu-child' + (inline ? '' : ' pm-over')}>
      <MenuLists label={label} {...content} className="pm-sub" style={inline ? undefined : flyoutStyle(rect, n)} onChoose={it => { onClose(); it.onSelect(); }} />
    </div>
  );
}

/** The menu at screen point (x, y), with a heading; closes on Escape, an outside press, or after an entry is picked. */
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
  const [pos, setPos] = useState({ left: x, top: y });
  /** The entry whose child is open, and where it is. */
  const [open, setOpen] = useState<{ act: string; rect: DOMRect } | null>(null);
  const openChild = (act: string, el: Element) => { if (open?.act !== act) setOpen({ act, rect: el.getBoundingClientRect() }); };

  // Keep the whole menu on screen
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const r = el.getBoundingClientRect(), m = 8;
    setPos({ left: Math.max(m, Math.min(x, innerWidth - r.width - m)), top: Math.max(m, Math.min(y, innerHeight - r.height - m)) });
  }, [x, y]);

  useEffect(() => {
    const down = (e: PointerEvent) => { if (!ref.current?.contains(e.target as Node)) onClose(); };
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    // Listen from the next frame, so the press that opened the menu does not close it
    const t = requestAnimationFrame(() => addEventListener('pointerdown', down, true));
    addEventListener('keydown', key);
    addEventListener('blur', onClose);
    return () => {
      cancelAnimationFrame(t);
      removeEventListener('pointerdown', down, true);
      removeEventListener('keydown', key);
      removeEventListener('blur', onClose);
    };
  }, [onClose]);

  useEffect(() => { ref.current?.querySelector<HTMLButtonElement>('button:not(:disabled)')?.focus(); }, []);

  const { edits, rest } = editsFirst(items);
  const entry = (it: ModMenuItem) => (
    <Fragment key={it.label}>
      <button role={it.checked === undefined ? 'menuitem' : 'menuitemradio'} aria-checked={it.checked} className={it.sep ? 'sep' : undefined} disabled={it.disabled}
        data-tip={it.tip} data-tip-title={it.tip && it.label} data-tip-side="right"
        {...(it.child ? { 'aria-haspopup': 'menu', 'aria-expanded': open?.act === it.act } : {})}
        onPointerEnter={e => { if (e.pointerType === 'mouse') { if (it.child) openChild(it.act, e.currentTarget); else setOpen(null); } }}
        onKeyDown={e => { if (it.child && e.key === 'ArrowRight') openChild(it.act, e.currentTarget); }}
        onClick={e => {
          if (!it.child) { onClose(); onPick(it.act); return; }
          // On a narrow screen it folds out under the entry, and in again
          if (open?.act === it.act && matchMedia(NARROW).matches) setOpen(null); else openChild(it.act, e.currentTarget);
        }}>
        <span>{it.label}</span>{it.checked && <i className="modmenu-on" aria-hidden="true">✓</i>}{it.keys && <kbd>{it.keys}</kbd>}{it.child && <span className="pm-arrow">▸</span>}
      </button>
      {it.child && open?.act === it.act && (
        <div className="modmenu-childbox" onKeyDown={e => {
          // From the first list, Left goes back to the entry; in the search box it moves the cursor
          const at = e.target as HTMLElement;
          if (e.key !== 'ArrowLeft' || at.matches('input') || at.closest('[role=menu]') !== e.currentTarget.querySelector('[role=menu]') || at.getAttribute('aria-expanded') === 'true') return;
          setOpen(null);
          (e.currentTarget.previousElementSibling as HTMLElement).focus();
        }}><ChildMenu child={it.child} label={it.label} rect={open.rect} onClose={onClose} /></div>
      )}
    </Fragment>
  );

  return createPortal(
    <div className={'modmenu' + (open ? ' childopen' : '')} ref={ref} role="menu" aria-label={title} style={pos} onContextMenu={e => e.preventDefault()}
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
