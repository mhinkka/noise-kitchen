// The guidance sent while the assistant works that it has not read yet, each message with a button that takes it back into the field.
import { useSyncExternalStore } from 'react';
import { draft } from './draft';
import type { GuidanceQueue } from './guidance';

/** The messages that wait, below the answer coming. */
export function WaitingGuidance({ queue }: { queue: GuidanceQueue }) {
  const waiting = useSyncExternalStore(queue.subscribe, () => queue.waiting);
  return (
    <>
      {waiting.map(w => (
        <div key={w.id} className="ai-q waiting">
          {w.text}
          <span>
            <em className="ai-busy">Waiting…</em>
            <button type="button" data-tip="Puts it back in the field, to change it or leave it out" onClick={() => draft.add(queue.takeBack(w.id))}>Take back</button>
          </span>
        </div>
      ))}
    </>
  );
}
