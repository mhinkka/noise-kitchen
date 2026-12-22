// The guidance sent while the assistant works that it has not read yet, each message with a button that takes it back into the field.
import { useSyncExternalStore } from 'react';
import { AttachmentChips } from './attachmentChips';
import { draft } from './draft';
import type { GuidanceQueue } from './guidance';

/** The messages that wait, below the answer coming. */
export function WaitingGuidance({ queue }: { queue: GuidanceQueue }) {
  const waiting = useSyncExternalStore(queue.subscribe, () => queue.waiting);
  const back = (id: number) => { const w = queue.takeBack(id); if (w) draft.add(w.text, w.files); };
  return (
    <>
      {waiting.map(w => (
        <div key={w.id} className="ai-q waiting">
          {w.text}
          <AttachmentChips files={w.files} />
          <span>
            <em className="ai-busy">Waiting…</em>
            <button type="button" data-tip="Puts it back in the field, to change it or leave it out" onClick={() => back(w.id)}>Take back</button>
          </span>
        </div>
      ))}
    </>
  );
}
