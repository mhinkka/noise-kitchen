// The button that deletes something saved in this browser, beside its entry in a menu or a palette. It takes two
// presses, as no Undo brings back what is deleted.
import { useState } from 'react';

/** What can be deleted: its name, and what deletes it. */
export interface MenuRemove { name: string; run(): void }

/** The button. The first press asks; leaving it takes the question back. onDone: called after the deletion. */
export function DeleteButton({ remove, onDone }: { remove: MenuRemove; onDone?(): void }) {
  const [asking, setAsking] = useState(false);
  const label = asking ? `Delete ${remove.name} for good` : `Delete ${remove.name}`;
  return (
    <button className={'pm-del' + (asking ? ' asking' : '')} aria-label={label} title={asking ? 'Press again to delete it for good. Undo does not bring it back.' : label}
      onBlur={() => setAsking(false)} onPointerLeave={e => { if (e.pointerType === 'mouse') setAsking(false); }}
      onClick={() => { if (!asking) { setAsking(true); return; } setAsking(false); remove.run(); onDone?.(); }}>
      {asking ? 'Delete?' : (
        <svg viewBox="0 0 12 12" width="13" height="13" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.2"><path d="M1.5 3h9M4.5 3V1.5h3V3M2.7 3l.5 7.5h5.6L9.3 3M4.9 5v3.7M7.1 5v3.7" /></svg>
      )}
    </button>
  );
}
