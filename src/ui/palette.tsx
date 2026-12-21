// A palette: a panel at the left of a view holding things to add to it, under a search box. It folds into a
// narrow strip, and on a small screen it lies over the view. Its contents are menu entries (see dropMenu.tsx),
// with sub-menus as sections that open in place. Used by the Add module and Add track palettes.
import { useRef, useState } from 'react';
import { DeleteButton } from './deleteButton';
import { focusEntry, NARROW, tipAttrs, type MenuEntry, type MenuItem, type MenuSearch, type MenuSub } from './dropMenu';

/** The contents of a view with a palette at their left. */
export function WithPalette({ palette, children }: { palette: React.ReactNode; children: React.ReactNode }) {
  return <div className="pal-row">{palette}{children}</div>;
}

/**
 * The palette. label: what it does, such as "Add module"; tip: the same in a sentence. onOpen folds it or opens
 * it. onLeave: the mouse has left it, which is the time to reorder its entries without moving them under the pointer.
 */
export function Palette({ label, tip, open, onOpen, entries, search, onLeave }: {
  label: string; tip: string; open: boolean; onOpen(open: boolean): void;
  entries: readonly MenuEntry[]; search: MenuSearch; onLeave?(): void;
}) {
  const [text, setText] = useState('');
  /** The sections that are open, by key. */
  const [sections, setSections] = useState<ReadonlySet<string>>(new Set());
  /** Whether it was opened by hand, rather than with the page: then typing goes to the search box. */
  const [byHand, setByHand] = useState(false);
  const list = useRef<HTMLUListElement>(null);

  if (!open) {
    return (
      <button className="pal-strip" aria-expanded={false} onClick={() => { setByHand(true); onOpen(true); }} data-tip={`${tip} Click to open.`} data-tip-title={label}>
        <span>+ {label}</span>
      </button>
    );
  }

  const searching = !!text.trim();
  const shown = searching ? search.find(text) : entries;
  const choose = (it: MenuItem) => {
    it.onSelect();
    // Where it covers the view, get out of the way of what was added
    if (window.matchMedia(NARROW).matches) onOpen(false);
  };
  const toggle = (key: string) => setSections(s => {
    const next = new Set(s);
    if (!next.delete(key)) next.add(key);
    return next;
  });
  /** Lets go of the keyboard after a click with a pointer, so that Space plays the song instead of pressing the entry again. */
  const letGo = (e: React.MouseEvent<HTMLElement>) => { if (e.detail) e.currentTarget.blur(); };

  const section = (e: MenuSub) => {
    const on = sections.has(e.key);
    return (
      <li key={e.key}>
        <button className="pal-entry pal-section" data-entry="" aria-expanded={on} {...tipAttrs({ title: e.title, tipTitle: e.tipTitle }, 'right')}
          onClick={b => { letGo(b); toggle(e.key); }}>
          <i className="pal-arrow" aria-hidden="true">▸</i>{e.color && <i className="pm-bar" style={{ background: e.color }} />}<span>{e.show ?? e.label}</span><span className="pm-n">{e.items.filter(x => x.kind !== 'head').length}</span>
        </button>
        {on && <ul className="pal-inner" aria-label={e.label}>{e.items.length ? e.items.map(entry) : <li className="pm-empty">{e.empty}</li>}</ul>}
      </li>
    );
  };
  const entry = (e: MenuEntry): React.ReactNode => e.kind === 'sub' ? section(e) : e.kind === 'head' ? (
    <li key={'h-' + e.key} className="pal-head" style={e.color ? { '--hc': e.color } as React.CSSProperties : undefined}>{e.label}</li>
  ) : (
    <li key={e.key} className={[e.sep && 'pal-sep', e.remove && 'pal-own'].filter(Boolean).join(' ') || undefined}>
      <button className="pal-entry" data-entry="" {...tipAttrs(e, 'right')} onClick={b => { letGo(b); choose(e); }}>
        {e.color && <i className="pm-bar" style={{ background: e.color }} />}<span>{e.label}</span>{e.badge && <span className="pm-badge">{e.badge}</span>}
      </button>
      {e.remove && <DeleteButton remove={e.remove} />}
      {e.star && (
        <button className={'pal-star' + (e.star.on ? ' on' : '')} aria-pressed={e.star.on} aria-label={e.star.label} title={e.star.label}
          onClick={b => { letGo(b); e.star!.toggle(); }}>{e.star.on ? '★' : '☆'}</button>
      )}
    </li>
  );

  /** The arrow keys move between the entries; Enter in the search box picks the first one, and Esc empties it. */
  const key = (e: React.KeyboardEvent<HTMLElement>) => {
    const inSearch = (e.target as Element).matches('input');
    const step = { ArrowDown: 1, ArrowUp: -1 }[e.key];
    if (step) focusEntry(e.currentTarget, step, 'input, [data-entry]');
    else if (inSearch && e.key === 'Enter' && searching) list.current?.querySelector<HTMLElement>('[data-entry]')?.click();
    else if (inSearch && e.key === 'Escape' && text) setText('');
    else return;
    e.preventDefault();
  };

  return (
    <section className="pal" aria-label={label} onKeyDown={key} onPointerLeave={e => { if (e.pointerType === 'mouse') onLeave?.(); }}>
      <header className="pal-top">
        <b data-tip={tip} data-tip-title={label}>{label}</b>
        <button aria-expanded aria-label={`Fold away ${label}`} title="Fold this panel away" onClick={() => onOpen(false)}>◂</button>
      </header>
      <input className="pm-search pal-search" type="search" value={text} placeholder={search.placeholder} aria-label={search.placeholder} enterKeyHint="go"
        autoFocus={byHand && window.matchMedia('(pointer: fine)').matches}
        onChange={e => { setText(e.target.value); list.current?.scrollTo({ top: 0 }); }} />
      <ul className="pal-list" ref={list}>
        {searching && !shown.length && <li className="pm-empty">{search.empty}</li>}
        {shown.map(entry)}
      </ul>
    </section>
  );
}
