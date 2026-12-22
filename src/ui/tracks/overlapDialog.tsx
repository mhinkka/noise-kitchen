// Asks what to do with clips that were put on top of others: make them one, move the others, or leave them.
import { useCallback, useEffect, useRef } from 'react';
import { SmallDialog } from '../smallDialog';

/** What can be done with them. */
export type OverlapChoice = 'merge' | 'later' | 'keep';

const CHOICES: { id: OverlapChoice; label: string; about: string }[] = [
  { id: 'merge', label: 'Merge them', about: 'The clips that overlap become one clip with the notes of all.' },
  { id: 'later', label: 'Move the others later', about: 'The clips underneath start where the ones you placed end. Clips in their way move on too.' },
  { id: 'keep', label: 'Leave them overlapping', about: 'Nothing else changes, and all of them play.' },
];

/** The question. under: how many clips are underneath. onChoose gets the answer, or null to put things back. */
export function OverlapDialog({ under, onChoose }: { under: number; onChoose(c: OverlapChoice | null): void }) {
  const first = useRef<HTMLButtonElement>(null);
  const cancel = useCallback(() => onChoose(null), [onChoose]);
  useEffect(() => { first.current?.focus(); }, []);
  return (
    <SmallDialog id="ovl-title" title="Clips overlap" onCancel={cancel}>
      <p className="empty">There {under === 1 ? 'is another clip' : `are ${under} other clips`} here already. What should happen?</p>
      {CHOICES.map((c, i) => (
        <button key={c.id} ref={i ? undefined : first} className="ovl-choice" onClick={() => onChoose(c.id)}>
          <b>{c.label}</b><small>{c.about}</small>
        </button>
      ))}
      <div className="about-bar"><button onClick={cancel}>Cancel</button></div>
    </SmallDialog>
  );
}
