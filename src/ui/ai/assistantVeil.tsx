// While Claude changes the song, the user's hand is kept off it, so that their changes never mix into the answer's one undo step: a veil
// over the whole page but the assistant's panel, which takes the pointer, and a guard that holds back keys outside the panel. Both go once
// the answer ends. See decision 51.
import { useEffect } from 'react';

/** Whether a key is for the panel or must still work: anything typed in the panel, and Ctrl+I (⌘I) that shows and hides it. */
const allowed = (e: KeyboardEvent) =>
  !!(e.target as HTMLElement | null)?.closest?.('.ai-panel') || ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'i');

/** The veil, with Stop. Renders nothing while `on` is false. */
export function AssistantVeil({ on, onStop }: { on: boolean; onStop(): void }) {
  useEffect(() => {
    if (!on) return;
    // In the capture phase, before any of the app's own key handlers
    const hold = (e: KeyboardEvent) => { if (!allowed(e)) { e.preventDefault(); e.stopPropagation(); } };
    addEventListener('keydown', hold, true);
    // A paste may also come from the menu of the browser
    const holdPaste = (e: ClipboardEvent) => { if (!(e.target as HTMLElement | null)?.closest?.('.ai-panel')) { e.preventDefault(); e.stopImmediatePropagation(); } };
    addEventListener('paste', holdPaste, true);
    document.body.classList.add('ai-veiled');
    return () => { removeEventListener('keydown', hold, true); removeEventListener('paste', holdPaste, true); document.body.classList.remove('ai-veiled'); };
  }, [on]);
  if (!on) return null;
  return (
    <div className="ai-veil" role="status">
      <div className="ai-veil-card">
        <span>The assistant is changing your song. It is yours again when the answer ends.</span>
        <button type="button" onClick={onStop}>Stop</button>
      </div>
    </div>
  );
}
