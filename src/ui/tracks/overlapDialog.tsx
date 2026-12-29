// Asks what to do with clips that were put on top of others: change their order, make them one, move the others, fade recordings into each other, or leave them.
import { useCallback, useEffect, useRef } from 'react';
import type { OverlapWays } from '../../core/clipOverlap';
import { SmallDialog } from '../smallDialog';

/** What can be done with them. */
export type OverlapChoice = 'swap' | 'merge' | 'takes' | 'crossfade' | 'later' | 'keep';

const CHOICES: { id: OverlapChoice; label: string; about: string }[] = [
  { id: 'takes', label: 'Play one at a time', about: 'Where they overlap, only the one you placed is heard. The others are kept under it: the number on the clip, such as 2/2, switches between them, and deleting the one that plays brings back the one before it.' },
  { id: 'swap', label: 'Change their order', about: 'What you dragged goes past the clips it was dropped on, and they close up behind it, so that none overlap.' },
  { id: 'merge', label: 'Merge them', about: 'The clips that overlap become one clip with the notes of all.' },
  { id: 'crossfade', label: 'Crossfade the recordings', about: 'Where two recordings overlap, the earlier fades out while the later fades in.' },
  { id: 'later', label: 'Move the others later', about: 'The clips underneath start where the ones you placed end. Clips in their way move on too.' },
  { id: 'keep', label: 'Leave them overlapping', about: 'Nothing else changes, and all of them play.' },
];

/** The question. under: how many clips are underneath; ways: which answers there are for these clips, besides moving them later. onChoose gets the answer, or null to put things back. */
export function OverlapDialog({ under, ways, onChoose }: { under: number; ways: OverlapWays & { swap: boolean }; onChoose(c: OverlapChoice | null): void }) {
  const first = useRef<HTMLButtonElement>(null);
  const cancel = useCallback(() => onChoose(null), [onChoose]);
  useEffect(() => { first.current?.focus(); }, []);
  return (
    <SmallDialog id="ovl-title" title="Clips overlap" onCancel={cancel} buttons={<><button onClick={cancel}>Cancel</button></>}>
      <p className="empty">There {under === 1 ? 'is another clip' : `are ${under} other clips`} here already. What should happen?</p>
      {CHOICES.filter(c => c.id === 'later' || ways[c.id]).map((c, i) => (
        <button key={c.id} ref={i ? undefined : first} className="ovl-choice" onClick={() => onChoose(c.id)}>
          <b>{c.label}</b><small>{c.about}</small>
        </button>
      ))}
      {ways.takes && !ways.keep && <p className="empty">To hear recordings at the same time, put them on tracks of their own.</p>}
    </SmallDialog>
  );
}
