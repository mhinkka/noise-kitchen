// Asks what to do with clips that were put on top of others: make them one, move the others, or leave them.
import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';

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
  useEffect(() => {
    first.current?.focus();
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); onChoose(null); } };
    addEventListener('keydown', esc, true);
    return () => removeEventListener('keydown', esc, true);
  }, [onChoose]);
  return createPortal(
    <div className="overlay" onPointerDown={e => { if (e.target === e.currentTarget) onChoose(null); }}>
      <div className="lib small ovl" role="dialog" aria-modal="true" aria-labelledby="ovl-title">
        <header>
          <h2 id="ovl-title">Clips overlap</h2>
          <button className="close" onClick={() => onChoose(null)} aria-label="Cancel">×</button>
        </header>
        <section className="lib-one">
          <p className="empty">There {under === 1 ? 'is another clip' : `are ${under} other clips`} here already. What should happen?</p>
          {CHOICES.map((c, i) => (
            <button key={c.id} ref={i ? undefined : first} className="ovl-choice" onClick={() => onChoose(c.id)}>
              <b>{c.label}</b><small>{c.about}</small>
            </button>
          ))}
          <div className="about-bar"><button onClick={() => onChoose(null)}>Cancel</button></div>
        </section>
      </div>
    </div>,
    document.body,
  );
}
