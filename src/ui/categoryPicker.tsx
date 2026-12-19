// The Category field of Instrument properties: choose a category, add one of your own, or delete one
// of your own. The built-in categories hold the example instruments and cannot be deleted.
import { useRef, useState } from 'react';
import { CATEGORIES, isBuiltinCategory, MAX_CATEGORY, sameCategory, tidyCategory } from '../core/categories';
import { createCategory, deleteCategory, readOwnCategories, savedInCategory } from './categoryStore';

/** The value of the select's last option, which opens the field for a new category. */
const NEW = '\u0000new';

/**
 * value: the rack's category ('' for none); onChange: set it, as one undoable step. disabled: for a
 * built-in instrument, which cannot be changed until it is renamed.
 */
export function CategoryPicker({ id, value, disabled, onChange }: {
  id: string; value: string; disabled?: boolean; onChange(category: string): void;
}) {
  const [own, setOwn] = useState(readOwnCategories);
  const [adding, setAdding] = useState(false);
  const [typed, setTyped] = useState('');
  const [error, setError] = useState('');
  const [confirm, setConfirm] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const current = tidyCategory(value) ?? '';
  // A category that came with a file or link, and is not in this browser's list, still shows
  const stray = current && !isBuiltinCategory(current) && !own.some(o => sameCategory(o, current)) ? current : '';
  const mine = !!current && own.some(o => sameCategory(o, current));

  const startAdding = () => { setAdding(true); setError(''); setTyped(''); requestAnimationFrame(() => input.current?.focus()); };
  const add = () => {
    const r = createCategory(typed);
    if ('error' in r) { setError(r.error); return; }
    setOwn(readOwnCategories());
    setAdding(false);
    onChange(r.name);
  };
  const remove = () => {
    deleteCategory(current);
    setOwn(readOwnCategories());
    setConfirm(false);
    onChange('');
  };
  const used = mine && confirm ? savedInCategory(current) : 0;

  return (
    <div className="catpick">
      <div className="catrow">
        <select id={id} value={current} disabled={disabled}
          onChange={e => { setConfirm(false); if (e.target.value === NEW) startAdding(); else onChange(e.target.value); }}>
          <option value="">None</option>
          <optgroup label="Built-in">{CATEGORIES.map(c => <option key={c} value={c}>{c}</option>)}</optgroup>
          {(own.length > 0 || stray) && (
            <optgroup label="Your own">
              {own.map(c => <option key={c} value={c}>{c}</option>)}
              {stray && <option value={stray}>{stray} (not in this browser’s list)</option>}
            </optgroup>
          )}
          <option value={NEW}>New category…</option>
        </select>
        {mine && !disabled && (confirm
          ? <button type="button" className="danger" onClick={remove}
            title="Deletes the category; the instruments in it are kept, with no category">Delete for good</button>
          : <button type="button" onClick={() => setConfirm(true)} aria-label={`Delete the category ${current}`}
            title="Delete this category of your own">Delete</button>)}
      </div>
      {confirm && mine && <p className="empty">{used
        ? `${used} saved instrument${used === 1 ? '' : 's'} in “${current}” will have no category.`
        : `No saved instrument is in “${current}”.`}</p>}
      {adding && !disabled && (
        <div className="catrow">
          <input ref={input} value={typed} maxLength={MAX_CATEGORY} placeholder="New category name" aria-label="New category name"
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
