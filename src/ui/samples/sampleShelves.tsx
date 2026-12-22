// The left part of the samples window: all samples, your categories, those in none and the app's own, each with how many it has. Samples dragged
// from the list are dropped on one to put them there, and a new category is made at the end.
import { useState } from 'react';
import { MAX_CATEGORY, sameCategory, sampleShelves } from '../../core/categories';
import { onShelf, type SampleRow, type SampleShelf } from '../../core/sampleList';
import { sampleCategories } from './sampleCategories';

/** The kind of what is dragged from the list: the ids of samples. */
export const DRAG_KIND = 'application/x-nk-samples';

/** Whether two shelves are the same. */
const same = (a: SampleShelf, b: SampleShelf) => (typeof a === 'string' || typeof b === 'string' ? a === b : sameCategory(a.category, b.category));

/** The shelves. onPick: shows one; onDrop: puts samples in a category, or in none. */
export function SampleShelves({ rows, shelf, onPick, onDrop }: {
  rows: readonly SampleRow[]; shelf: SampleShelf; onPick(s: SampleShelf): void; onDrop(ids: string[], category?: string): void;
}) {
  /** What is typed for a new category, while it is being made. */
  const [typed, setTyped] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [over, setOver] = useState<string | null>(null);
  const add = () => {
    const r = sampleCategories.create(typed ?? '');
    if ('error' in r) { setError(r.error); return; }
    setTyped(null);
    onPick({ category: r.name });
  };
  const entry = (s: SampleShelf, name: string, color?: string) => {
    const key = typeof s === 'string' ? s : `c:${s.category}`, takes = s === 'none' || typeof s !== 'string';
    const drop = takes ? {
      onDragOver: (e: React.DragEvent) => { if (e.dataTransfer.types.includes(DRAG_KIND)) { e.preventDefault(); setOver(key); } },
      onDragLeave: () => setOver(null),
      onDrop: (e: React.DragEvent) => {
        const ids = e.dataTransfer.getData(DRAG_KIND);
        setOver(null);
        if (!ids) return;
        e.preventDefault();
        e.stopPropagation();
        onDrop(ids.split(' '), typeof s === 'string' ? undefined : s.category);
      },
    } : {};
    return (
      <button key={key} className={'smw-shelf' + (same(s, shelf) ? ' on' : '') + (over === key ? ' over' : '')} aria-pressed={same(s, shelf)} onClick={() => onPick(s)} {...drop}>
        <i style={{ background: color ?? 'transparent' }} /><span>{name}</span><small>{rows.filter(r => onShelf(r, s)).length}</small>
      </button>
    );
  };
  return (
    <nav className="smw-shelves" aria-label="Categories of samples">
      {entry('all', 'All samples')}
      {sampleCategories.own().map(c => entry({ category: c }, c, sampleCategories.rules.color(c)))}
      {entry('none', 'No category', sampleCategories.rules.color())}
      {entry('builtin', sampleShelves.builtin, sampleShelves.color({ builtin: true }))}
      {typed === null
        ? <button className="smw-new" onClick={() => { setTyped(''); setError(''); }}>New category…</button>
        : (
          <form className="smw-newform" onSubmit={e => { e.preventDefault(); add(); }}>
            <input autoFocus value={typed} maxLength={MAX_CATEGORY} placeholder="Name" aria-label="Name of the new category" onChange={e => { setTyped(e.target.value); setError(''); }}
              onKeyDown={e => { if (e.key === 'Escape') { e.stopPropagation(); setTyped(null); } }} />
            <button className="primary" disabled={!typed.trim()}>Add</button>
          </form>
        )}
      {error && <p className="note bad" role="status">{error}</p>}
    </nav>
  );
}
