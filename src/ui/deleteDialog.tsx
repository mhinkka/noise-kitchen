// Asks before something saved in this browser is deleted, for the buttons with words in dialogs. A bin in a menu asks in its own place instead
// (deleteButton.tsx), as a dialog would close the menu.
import { useEffect, useRef } from 'react';
import type { MenuRemove } from './deleteButton';
import { SmallDialog } from './smallDialog';

/** The question. The keyboard starts at Cancel, so that pressing Enter twice deletes nothing, and goes back to where it was. */
export function DeleteDialog({ remove, onClose }: { remove: MenuRemove; onClose(): void }) {
  const cancel = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    cancel.current?.focus();
    return () => before?.focus();
  }, []);
  return (
    <SmallDialog id="delete-title" title="Delete from browser" onCancel={onClose}
      buttons={<><button type="button" ref={cancel} onClick={onClose}>Cancel</button><button type="button" className="danger" onClick={() => { onClose(); remove.run(); }}>Delete</button></>}>
      <p>Delete the saved copy of “{remove.name}” from this browser?</p>
      <p className="empty">What you have open stays open. Undo brings the copy back, until you close or reload the app.</p>
    </SmallDialog>
  );
}
