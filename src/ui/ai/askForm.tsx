// The field to ask the assistant in, under a divider that makes it higher, with the files attached over it, and beside it the buttons: attaching, and Send, whose place Stop takes while an answer
// runs. What is written then is guidance for the work under way, and brings Send back until it is sent.
import { useCallback, useEffect, useState, type RefObject } from 'react';
import { clamp } from '../../core/params';
import { chooseFiles } from '../chooseFiles';
import { useDivider } from '../divider';
import { ASSISTANT_FIELD, setSettings, useSettings } from '../settings';
import type { AssistantLoop } from './assistantLoop';
import { takesNow, useAssistantWay } from './assistantAccess';
import { copiedFile, looksCopied } from './attach';
import { AttachmentChips } from './attachmentChips';
import { draft, useDraftFiles, useDraftProblem, useDraftText } from './draft';

/** How long after sending Stop stays away, in milliseconds, so that a double click on Send does not stop what it sent. */
const STOP_AFTER = 700;

/** Whether something was sent just now, and what to call as it is. */
function useJustSent(): [boolean, () => void] {
  /** How many times something was sent: each starts the wait anew. */
  const [sent, setSent] = useState(0), [over, setOver] = useState(0);
  useEffect(() => {
    const t = setTimeout(() => setOver(sent), STOP_AFTER);
    return () => clearTimeout(t);
  }, [sent]);
  return [sent !== over, useCallback(() => setSent(n => n + 1), [])];
}

/** The height a drag of the divider over the field gives: higher upwards, to half of a window so many pixels high. */
export const fieldHeight = (from: number, px: number, windowHeight: number) => clamp(from - px, ASSISTANT_FIELD.min, Math.max(ASSISTANT_FIELD.min, windowHeight / 2));

/** The form. field: its text field, for whoever puts something in it; focus: whether typing goes there as it opens; onFiles attaches files. */
export function AskForm({ loop, running, focus, field, onFiles }: {
  loop: AssistantLoop; running: boolean; focus: boolean; field: RefObject<HTMLTextAreaElement>; onFiles(files: readonly File[]): void;
}) {
  const text = useDraftText(), files = useDraftFiles(), problem = useDraftProblem(), way = useAssistantWay(), takes = takesNow();
  useEffect(() => { if (focus) field.current?.focus(); }, [focus, field]);
  const { assistantField } = useSettings(), most = fieldHeight(Infinity, 0, innerHeight);
  const { now: height, bar } = useDivider({
    axis: 'y', value: Math.min(assistantField, most), min: ASSISTANT_FIELD.min, max: most, step: -24, place: (from, px) => fieldHeight(from, px, innerHeight),
    onSet: h => setSettings({ assistantField: Math.round(h) }),
    label: 'Height of the message field', tip: 'Drag to make the message field higher or lower, or use the arrow keys.',
  });
  const [justSent, markSent] = useJustSent();
  const send = () => {
    if (!text.trim()) return;
    markSent();
    const said = draft.take();
    void loop.send(said.text, said.files);
  };
  const choose = async () => {
    const chosen = await chooseFiles({ multiple: true });
    if (chosen.length) onFiles(chosen);
    field.current?.focus();
  };
  const tip = running ? 'The assistant reads this at its next step and goes on with it in mind. If it finishes first, it answers it next.'
    : files.length && !text.trim() ? 'Say what to do with what you attached' : undefined;
  return (<>
    <div {...bar} />
    <form className="ai-ask" onSubmit={e => { e.preventDefault(); send(); }}>
      {problem && <p className="ai-note problem" role="alert">{problem}</p>}
      <AttachmentChips files={files} onRemove={name => draft.removeFile(name)} />
      {way === 'plan' && files.some(f => f.kind === 'picture') && <p className="ai-note">The assistant sees a picture only with the question it comes with. Attach it again to ask more about it later.</p>}
      <textarea ref={field} value={text} rows={2} style={{ minHeight: `calc(min(${height}px, 50vh)/var(--ui, 1))` }} aria-label={running ? 'Add guidance for the assistant' : 'Ask the assistant'}
        placeholder={running ? 'Add guidance… (read at the assistant’s next step)' : 'Ask the assistant… (Enter sends, Shift+Enter starts a new line)'}
        onChange={e => draft.set(e.target.value)}
        onPaste={e => { const f = [...e.clipboardData.files]; if (f.length) { e.preventDefault(); onFiles(f); return; }
          const said = e.clipboardData.getData('text/plain');
          if (looksCopied(said)) { e.preventDefault(); void copiedFile(said).then(x => onFiles([x])); } }}
        onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); send(); } }} />
      <div className="ai-ask-buttons">
        <button type="button" className="ai-attach" aria-label="Attach files" onClick={() => void choose()} data-tip-title="Attach files"
          data-tip={`${takes.pdf ? 'Texts, songs, instruments, MIDI and tracker files, pictures and PDF files' : takes.pictures ? 'Texts, songs, instruments, MIDI and tracker files and pictures' : 'Texts, songs, instruments, MIDI and tracker files'} for the assistant to read. Nothing is opened in the app. What you attach is sent to Anthropic with your question. You can also drop files on this panel, or paste them.`}>+</button>
        {running && !text.trim() && !justSent ? <button key="stop" type="button" className="ai-stop" onClick={() => loop.stop()}>Stop</button>
          : <button key="send" type="submit" className="primary" disabled={!text.trim()} data-tip={tip}>Send</button>}
      </div>
    </form>
  </>);
}
