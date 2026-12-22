// The field to ask the assistant in, with the files attached over it, Send, and Stop while an answer runs: what is sent then is guidance for
// the work under way.
import { useEffect, type RefObject } from 'react';
import { chooseFiles } from '../chooseFiles';
import type { AssistantLoop } from './assistantLoop';
import { takesNow, useAssistantWay } from './assistantAccess';
import { AttachmentChips } from './attachmentChips';
import { draft, useDraftFiles, useDraftProblem, useDraftText } from './draft';

/** The form. field: its text field, for whoever puts something in it; focus: whether typing goes there as it opens; onFiles attaches files. */
export function AskForm({ loop, running, focus, field, onFiles }: {
  loop: AssistantLoop; running: boolean; focus: boolean; field: RefObject<HTMLTextAreaElement>; onFiles(files: readonly File[]): void;
}) {
  const text = useDraftText(), files = useDraftFiles(), problem = useDraftProblem(), way = useAssistantWay(), takes = takesNow();
  useEffect(() => { if (focus) field.current?.focus(); }, [focus, field]);
  const send = () => {
    if (!text.trim()) return;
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
  return (
    <form className="ai-ask" onSubmit={e => { e.preventDefault(); send(); }}>
      {problem && <p className="ai-note problem" role="alert">{problem}</p>}
      <AttachmentChips files={files} onRemove={name => draft.removeFile(name)} />
      {way === 'plan' && files.some(f => f.kind === 'picture') && <p className="ai-note">The assistant sees a picture only with the question it comes with. Attach it again to ask more about it later.</p>}
      <button type="button" className="ai-attach" aria-label="Attach files" onClick={() => void choose()} data-tip-title="Attach files"
        data-tip={`${takes.pdf ? 'Texts, songs, instruments, MIDI files, pictures and PDF files' : takes.pictures ? 'Texts, songs, instruments, MIDI files and pictures' : 'Texts, songs, instruments and MIDI files'} for the assistant to read. Nothing is opened in the app. What you attach is sent to Anthropic with your question. You can also drop files on this panel, or paste them.`}>+</button>
      <textarea ref={field} value={text} rows={3} aria-label={running ? 'Add guidance for the assistant' : 'Ask the assistant'}
        placeholder={running ? 'Add guidance… (read at the assistant’s next step)' : 'Ask the assistant… (Enter sends, Shift+Enter starts a new line)'}
        onChange={e => draft.set(e.target.value)}
        onPaste={e => { const f = [...e.clipboardData.files]; if (f.length) { e.preventDefault(); onFiles(f); } }}
        onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); send(); } }} />
      <div className="ai-ask-buttons">
        <button type="submit" className="primary" disabled={!text.trim()} data-tip={tip}>Send</button>
        {running && <button type="button" className="ai-stop" onClick={() => loop.stop()}>Stop</button>}
      </div>
    </form>
  );
}
