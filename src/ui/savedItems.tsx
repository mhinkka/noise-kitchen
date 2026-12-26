// The folded list of things saved in this browser, in the Instrument and Song properties dialogs, with
// buttons to load each and to delete it.
import { useState } from 'react';
import type { SavedItem } from '../core/savings';
import { DeleteDialog } from './deleteDialog';

const when = (iso: string) => {
  const d = new Date(iso);
  return isNaN(+d) ? '' : d.toLocaleDateString(undefined, { day: 'numeric', month: 'short' }) + ' ' + d.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });
};

/** What is saved, as a list. about: a few words on each, such as its size; color: the colour of each; empty: shown while there is nothing. */
export function SavedItems<T>({ items, empty, about, color, onLoad, onDelete }: {
  items: readonly SavedItem<T>[]; empty: string; about(x: T): string; color(x: T): string; onLoad(item: SavedItem<T>): void; onDelete(name: string): void;
}) {
  const [asking, setAsking] = useState<string | null>(null);
  return (
    <details className="set-details saved-details">
      <summary>Saved in this browser ({items.length})</summary>
      {items.length === 0 && <p className="empty">{empty}</p>}
      <ul className="saved">
        {items.map(s => (
          <li key={s.name}>
            <i className="pm-bar" style={{ background: color(s.value) }} />
            <div><b>{s.name}</b><span>{when(s.saved)} · {about(s.value)}</span></div>
            <button onClick={() => onLoad(s)}>Load</button>
            <button aria-haspopup="dialog" onClick={() => setAsking(s.name)} aria-label={`Delete ${s.name}`}>Delete</button>
          </li>
        ))}
      </ul>
      {asking !== null && <DeleteDialog remove={{ name: asking, run: () => onDelete(asking) }} onClose={() => setAsking(null)} />}
    </details>
  );
}
