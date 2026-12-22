// The field to ask the assistant in, with Send, and Stop while an answer runs: what is sent then is guidance for the work under way.
import { useEffect, type RefObject } from 'react';
import type { AssistantLoop } from './assistantLoop';
import { draft, useDraftText } from './draft';

/** The form. field: its text field, for whoever puts something in it; focus: whether typing goes there as it opens. */
export function AskForm({ loop, running, focus, field }: { loop: AssistantLoop; running: boolean; focus: boolean; field: RefObject<HTMLTextAreaElement> }) {
  const text = useDraftText();
  useEffect(() => { if (focus) field.current?.focus(); }, [focus, field]);
  const send = () => {
    if (!text.trim()) return;
    draft.set('');
    void loop.send(text);
  };
  return (
    <form className="ai-ask" onSubmit={e => { e.preventDefault(); send(); }}>
      <textarea ref={field} value={text} rows={3} aria-label={running ? 'Add guidance for the assistant' : 'Ask the assistant'}
        placeholder={running ? 'Add guidance… (read at the assistant’s next step)' : 'Ask the assistant… (Enter sends, Shift+Enter starts a new line)'}
        onChange={e => draft.set(e.target.value)}
        onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); send(); } }} />
      <div className="ai-ask-buttons">
        <button type="submit" className="primary" disabled={!text.trim()}
          {...(running ? { 'data-tip': 'The assistant reads this at its next step and goes on with it in mind. If it finishes first, it answers it next.' } : {})}>Send</button>
        {running && <button type="button" className="ai-stop" onClick={() => loop.stop()}>Stop</button>}
      </div>
    </form>
  );
}
