// The Category field of Instrument properties and Song properties: choose a category, add one of your own, or delete one
// of your own. The built-in categories hold the examples and cannot be deleted.
import { useRef, useState } from 'react';
import { MAX_CATEGORY, sameCategory } from '../core/categories';
import type { PickableCategories } from './categoryStore';

/** The value of the select's last option, which opens the field for a new category. */
const NEW = '\u0000new';

/**
 * store: the categories to choose from. value: the one chosen ('' for none); onChange: set it, as one undoable step.
 * disabled: for a built-in instrument or an example song, which cannot be changed until it is renamed.
 */
export function CategoryPicker({ store, id, value, disabled, onChange }: {
  store: PickableCategories; id: string; value: string; disabled?: boolean; onChange(category: string): void;
}) {
  const [own, setOwn] = useState(() => store.own());
  const [adding, setAdding] = useState(false);
  const [typed, setTyped] = useState('');
  const [error, setError] = useState('');
  const [confirm, setConfirm] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const current = store.rules.tidy(value) ?? '';
  // A category that came with a file or link, and is not in this browser's list, still shows
  const stray = current && !store.rules.isBuiltin(current) && !own.some(o => sameCategory(o, current)) ? current : '';
  const mine = !!current && own.some(o => sameCategory(o, current));

  const startAdding = () => { setAdding(true); setError(''); setTyped(''); requestAnimationFrame(() => input.current?.focus()); };
  const add = () => {
    const r = store.create(typed);
    if ('error' in r) { setError(r.error); return; }
    setOwn(store.own());
    setAdding(false);
    onChange(r.name);
  };
  const remove = () => {
    store.delete?.(current);
    setOwn(store.own());
    setConfirm(false);
    onChange('');
  };
  const used = mine && confirm ? store.count(current) : 0;

  return (
    <div className="catpick">
      <div className="catrow">
        <i className="pm-bar" style={{ background: store.rules.color(current) }} />
        <select id={id} value={current} disabled={disabled}
          onChange={e => { setConfirm(false); if (e.target.value === NEW) startAdding(); else onChange(e.target.value); }}>
          <option value="">None</option>
          {store.rules.builtin.length > 0 && <optgroup label="Built-in">{store.rules.builtin.map(c => <option key={c} value={c}>{c}</option>)}</optgroup>}
          {(own.length > 0 || stray) && (
            <optgroup label="Your own">
              {own.map(c => <option key={c} value={c}>{c}</option>)}
              {stray && <option value={stray}>{stray} (not in this browser’s list)</option>}
            </optgroup>
          )}
          <option value={NEW}>New category…</option>
        </select>
        {mine && !disabled && store.delete && (confirm
          ? <button type="button" className="danger" onClick={remove}
            title={`Deletes the category; the ${store.noun}s in it are kept, with no category`}>Delete for good</button>
          : <button type="button" onClick={() => setConfirm(true)} aria-label={`Delete the category ${current}`}
            title="Delete this category of your own">Delete</button>)}
      </div>
      {confirm && mine && <p className="empty">{used
        ? `${used} saved ${store.noun}${used === 1 ? '' : 's'} in “${current}” will have no category.`
        : `No saved ${store.noun} is in “${current}”.`}</p>}
      {adding && !disabled && (
        <div className="catrow">
          <input ref={input} data-own-esc="" value={typed} maxLength={MAX_CATEGORY} placeholder="New category name" aria-label="New category name"
            onChange={e => { setTyped(e.target.value); setError(''); }}
            onKeyDown={e => {
              // Enter adds the category rather than submitting the dialog's form; Esc stops adding, not the dialog
              if (e.key === 'Enter') { e.preventDefault(); add(); }
              if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); setAdding(false); }
            }} />
          <button type="button" className="primary" disabled={!typed.trim()} onClick={add}>Add</button>
          <button type="button" onClick={() => setAdding(false)}>Cancel</button>
        </div>
      )}
      {error && <p className="note bad" role="status">{error}</p>}
    </div>
  );
}
