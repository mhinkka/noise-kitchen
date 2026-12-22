// A question in the conversation with the assistant, with a pencil that opens it for changing. Sent again, it takes the place of itself and
// of all that came after it. See decision 81.
import { useEffect, useRef, useState } from 'react';
import type { ShownEntry } from '../../core/ai/conversation';
import { questionText } from '../../core/ai/editQuestion';
import { AttachmentChips } from './attachmentChips';

/** What the pencil and the field for changing need. */
export interface QuestionEditing {
  /** Whether this question is open for changing. */
  open: boolean;
  /** Whether its answer is still coming, and whether there is anything after it. */
  running: boolean; answered: boolean;
  onOpen(): void; onClose(): void; onSend(text: string): void;
}

/** The field a question is changed in. */
function QuestionField({ e, editing }: { e: ShownEntry; editing: QuestionEditing }) {
  const [text, setText] = useState(() => questionText(e));
  const field = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    const el = field.current;
    if (!el) return;
    el.focus();
    el.setSelectionRange(el.value.length, el.value.length);
  }, []);
  const send = () => { if (text.trim()) editing.onSend(text); };
  return (
    <form className="ai-edit" onSubmit={ev => { ev.preventDefault(); send(); }}>
      <textarea ref={field} value={text} rows={Math.min(8, Math.max(2, text.split('\n').length))} aria-label="Change your message" onChange={ev => setText(ev.target.value)}
        onKeyDown={ev => {
          if (ev.nativeEvent.isComposing) return;
          if (ev.key === 'Enter' && !ev.shiftKey) { ev.preventDefault(); send(); }
          else if (ev.key === 'Escape') { ev.preventDefault(); ev.stopPropagation(); editing.onClose(); }
        }} />
      <Files e={e} />
      <p className="ai-note">{editing.running ? 'Sending stops the answer and asks again. ' : editing.answered ? 'Sending replaces everything after this message. ' : ''}Changes already made to your song stay: Undo takes them back.</p>
      <div className="ai-edit-buttons">
        <button type="button" onClick={editing.onClose}>Cancel</button>
        <button type="submit" className="primary" disabled={!text.trim()}>Send</button>
      </div>
    </form>
  );
}

/** The files that went with a question. */
const Files = ({ e }: { e: ShownEntry }) => <AttachmentChips files={e.parts.flatMap(p => (p.kind === 'file' ? [{ name: p.text, kind: p.file }] : []))} />;

/** A question. editing: none when it cannot be changed. */
export function QuestionEntry({ e, editing }: { e: ShownEntry; editing?: QuestionEditing }) {
  if (editing?.open) return <QuestionField e={e} editing={editing} />;
  const bubble = <div className="ai-q">{e.parts.flatMap(p => (p.kind === 'file' ? [] : [p.text])).join('\n')}<Files e={e} /></div>;
  if (!editing) return bubble;
  return (
    <div className="ai-said">
      <button type="button" className="ai-pencil" aria-label="Edit this message" data-tip-title="Edit" data-tip="Change this message and send it again. The conversation goes on from here." onClick={editing.onOpen}>
        <svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" aria-hidden="true"><path d="M2.5 13.5l.8-3.2 7.6-7.6 2.4 2.4-7.6 7.6zM9.4 4.2l2.4 2.4" /></svg>
      </button>
      {bubble}
    </div>
  );
}
