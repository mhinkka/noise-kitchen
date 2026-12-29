// A palette: a panel at the left of a view holding things to add to it, under a search box. It folds into a
// narrow strip, and where the view is small it lies over it (paletteRoom.ts). Its contents are menu entries (see menuLists.tsx),
// with sub-menus as categories that open in place, and headings that fold away what is under them. Both look alike, in the colour of what they hold, with a count. Used by the Add module and Add track palettes.
import { useMemo, useRef, useState } from 'react';
import { DeleteButton } from './deleteButton';
import { FoldButton, FoldStrip } from './foldStrip';
import { moveByKey, moveInTree } from './menuKeys';
import { choosable, countsUnder, isUnfolded, tipAttrs, withoutFolded, type MenuEntry, type MenuHeading, type MenuItem, type MenuSearch, type MenuSub } from './menuLists';
import { PaletteOver, useLiesOver, usePaletteOpen } from './paletteRoom';
import { headingColor, useTheme } from './themes';
import { keptTexts, useKeptScroll, useLeft } from './viewMemory';

/** The contents of a view with a palette at their left. */
export function WithPalette({ palette, children }: { palette: React.ReactNode; children: React.ReactNode }) {
  const row = useRef<HTMLDivElement>(null), over = useLiesOver(row);
  return <div className="pal-row" ref={row}><PaletteOver.Provider value={over}>{palette}</PaletteOver.Provider>{children}</div>;
}

/** A set with a key put in, or taken out if it was there. */
const toggled = (s: ReadonlySet<string>, key: string): ReadonlySet<string> => {
  const next = new Set(s);
  if (!next.delete(key)) next.add(key);
  return next;
};

/**
 * The palette. label: what it does, such as "Add module"; tip: the same in a sentence. onOpen folds it or opens
 * it. onLeave: the mouse has left it, which is the time to reorder its entries without moving them under the pointer.
 */
export function Palette({ label, tip, open: saved, onOpen: save, entries, search, onLeave }: {
  label: string; tip: string; open: boolean; onOpen(open: boolean): void;
  entries: readonly MenuEntry[]; search: MenuSearch; onLeave?(): void;
}) {
  const { over, open, setOpen: onOpen } = usePaletteOpen(saved, save);
  const [text, setText] = useState(''), theme = useTheme();
  /** The sections that are open, by key. */
  const [sections, setSections] = useState<ReadonlySet<string>>(() => new Set(keptTexts(`open:${label}`)));
  useLeft(`open:${label}`, useMemo(() => [...sections], [sections]));
  /** The headings that are not as they started, by key: open, or folded where they start open. */
  const [turned, setTurned] = useState<ReadonlySet<string>>(() => new Set(keptTexts(`unfolded:${label}`)));
  useLeft(`unfolded:${label}`, useMemo(() => [...turned], [turned]));
  /** Whether it was opened by hand, rather than with the page: then typing goes to the search box. */
  const [byHand, setByHand] = useState(false);
  const list = useRef<HTMLUListElement>(null);
  useKeptScroll(list, label, text, open);

  if (!open) {
    return (
      <FoldStrip label={`+ ${label}`} title={label} tip={tip} onOpen={() => { setByHand(true); onOpen(true); }} />
    );
  }

  const searching = !!text.trim();
  const shown = searching ? search.find(text) : entries;
  const choose = (it: MenuItem) => {
    it.onSelect();
    // Where it covers the view, get out of the way of what was added
    if (over) onOpen(false);
  };
  /** Lets go of the keyboard after a click with a pointer, so that Space plays the song instead of pressing the entry again. */
  const letGo = (e: React.MouseEvent<HTMLElement>) => { if (e.detail) e.currentTarget.blur(); };

  /** The button of a heading or category, which opens what is under it, with how much that is. depth: how many it is under itself, for the arrow keys. */
  const folding = (label: React.ReactNode, count: number, depth: number, on: boolean, toggle: () => void, tip: ReturnType<typeof tipAttrs> = {}) => (
    <button className="pal-headfold" data-entry={depth} aria-expanded={on} {...tip} onClick={b => { letGo(b); toggle(); }}>
      <span>{label}</span><i className="pal-arrow" aria-hidden="true">▸</i><span className="pm-n">{count}</span>
    </button>
  );

  const section = (e: MenuSub, depth: number) => {
    const on = sections.has(e.key);
    return (
      <li key={e.key}>
        <div className="pal-head pal-category" style={headingColor(e.color, theme)}>
          {folding(e.show ?? e.label, choosable(e.items).length, depth, on, () => setSections(s => toggled(s, e.key)), tipAttrs({ title: e.title, tipTitle: e.tipTitle }, 'right'))}
        </div>
        {on && <ul className="pal-inner" aria-label={e.label}>{e.items.length ? listed(e.items, depth + 1) : <li className="pm-empty">{e.empty}</li>}</ul>}
      </li>
    );
  };
  const entry = (e: MenuEntry, depth: number): React.ReactNode => e.kind === 'sub' ? section(e, depth) : e.kind === 'head' ? (
    <li key={'h-' + e.key} className="pal-head" style={headingColor(e.color, theme)}>{e.label}</li>
  ) : (
    <li key={e.key} className={[e.sep && 'pal-sep', e.remove && 'pal-own'].filter(Boolean).join(' ') || undefined}>
      <button className={'pal-entry' + (e.action ? ' pal-action' : '')} data-entry={depth} {...tipAttrs(e, 'right')} onClick={b => { letGo(b); choose(e); }}>
        {e.color && <i className="pm-bar" style={{ background: e.color }} />}<span>{e.label}</span>{e.badge && <span className="pm-badge">{e.badge}</span>}
      </button>
      {e.remove && <DeleteButton remove={e.remove} />}
      {e.star && (
        <button className={'pal-star' + (e.star.on ? ' on' : '')} aria-pressed={e.star.on} aria-label={e.star.label} title={e.star.label}
          onClick={b => { letGo(b); e.star!.toggle(); }}>{e.star.on ? '★' : '☆'}</button>
      )}
    </li>
  );

  /** A heading of the list or of a category in it, which folds what is under it. */
  const heading = (e: MenuHeading, count: number, depth: number) => (
    <li key={'h-' + e.key} className="pal-head" style={headingColor(e.color, theme)}>
      {folding(e.label, count, depth, isUnfolded(e, turned), () => setTurned(s => toggled(s, e.key)))}
    </li>
  );

  /** The entries of the list, or of a category in it, without what is folded away. */
  const listed = (items: readonly MenuEntry[], depth = 0) => {
    const counts = countsUnder(items);
    let under = false;
    return withoutFolded(items, turned).map(e => {
      if (e.kind === 'head') { under = true; return heading(e, counts.get(e.key) ?? 0, depth); }
      if (e.kind !== 'sub' && e.apart) under = false;
      return entry(e, under ? depth + 1 : depth);
    });
  };

  /** The arrow keys move between the entries, and into headings and out of them; Enter in the search box picks the first one, and Esc empties it. */
  const key = (e: React.KeyboardEvent<HTMLElement>) => {
    const inSearch = (e.target as Element).matches('input');
    if (moveInTree(e) || moveByKey(e, 'input, [data-entry]')) return;
    if (inSearch && e.key === 'Enter' && searching) list.current?.querySelector<HTMLElement>('[data-entry]')?.click();
    else if (inSearch && e.key === 'Escape' && text) setText('');
    else return;
    e.preventDefault();
  };

  return (
    <>
    {over && <div className="pal-strip" aria-hidden="true" />}
    <section className={over ? 'pal over' : 'pal'} aria-label={label} onKeyDown={key} onPointerLeave={e => { if (e.pointerType === 'mouse') onLeave?.(); }}>
      <header className="pal-top">
        <b data-tip={tip} data-tip-title={label}>{label}</b>
        <FoldButton title={label} onFold={() => onOpen(false)} />
      </header>
      <input className="pm-search pal-search" type="search" value={text} placeholder={search.placeholder} aria-label={search.placeholder} enterKeyHint="go"
        autoFocus={byHand && window.matchMedia('(pointer: fine)').matches}
        onChange={e => { setText(e.target.value); list.current?.scrollTo({ top: 0 }); }} />
      <ul className="pal-list" ref={list}>
        {searching && !shown.length && <li className="pm-empty">{search.empty}</li>}
        {searching ? shown.map(e => entry(e, 0)) : listed(shown)}
      </ul>
    </section>
    </>
  );
}
