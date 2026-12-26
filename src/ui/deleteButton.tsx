// The buttons that delete something saved in this browser: a bin beside its entry in a menu or a palette, and one with
// words in a properties dialog. The bin takes two presses, as it is easily hit by mistake, and the one with words asks in a dialog.
// Undo brings back what is deleted (see deletions.ts).
import { useState } from 'react';
import { DeleteDialog } from './deleteDialog';

/** What can be deleted: its name, and what deletes it. */
export interface MenuRemove { name: string; run(): void }

/** What pressing it again does, as a tooltip. */
const AGAIN = 'Press again to delete it. Undo brings it back, until you close or reload the app.';

/** A button that takes two presses to run: the first asks, and leaving the button takes the question back. Gives whether it asks, and the button's handlers. */
function useAskFirst(run: () => void) {
  const [asking, setAsking] = useState(false), stop = () => setAsking(false);
  return {
    asking,
    handlers: {
      onBlur: stop,
      onPointerLeave: (e: React.PointerEvent) => { if (e.pointerType === 'mouse') stop(); },
      onClick: () => { setAsking(!asking); if (asking) run(); },
    },
  };
}

/** The button with words, for a properties dialog: deletes the copy saved under this name, once a dialog has asked. To be shown only while there is one.
 * label: what it says, where Delete alone could mean something else. */
export function DeleteSavedButton({ remove, label = 'Delete' }: { remove: MenuRemove; label?: string }) {
  const [asking, setAsking] = useState(false);
  return (
    <>
      <button type="button" aria-haspopup="dialog" onClick={() => setAsking(true)} title={`Deletes “${remove.name}” from this browser. What you have open stays open.`}>{label}</button>
      {asking && <DeleteDialog remove={remove} onClose={() => setAsking(false)} />}
    </>
  );
}

/** The drawing of a bin. */
export const BinIcon = () => (
  <svg viewBox="0 0 12 12" width="13" height="13" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.2"><path d="M1.5 3h9M4.5 3V1.5h3V3M2.7 3l.5 7.5h5.6L9.3 3M4.9 5v3.7M7.1 5v3.7" /></svg>
);

/** The bin. */
export function DeleteButton({ remove }: { remove: MenuRemove }) {
  const { asking, handlers } = useAskFirst(remove.run);
  const label = asking ? `Really delete ${remove.name}` : `Delete ${remove.name}`;
  return (
    <button className={'pm-del' + (asking ? ' asking' : '')} aria-label={label} title={asking ? AGAIN : label} {...handlers}>
      {asking ? 'Delete?' : (
        <BinIcon />
      )}
    </button>
  );
}
