// The assistant's panel, right of the views: the conversation, a field to ask in, Stop while an answer runs, what each answer cost, and
// Clear. Shown only while there is a key (App.tsx asks aiKey). Claude's text is drawn as Markdown, never as HTML. See "The panel" in docs/ai-plan.md.
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { costText } from '../../core/ai/cost';
import type { ShownEntry, ShownPart } from '../../core/ai/conversation';
import type { Change } from '../../core/ai/operations';
import { Markdown } from '../markdown';
import type { AssistantLoop } from './assistantLoop';
import { conversation } from './conversationStore';

/** Shows in the app what a change names (a track, a module or a clip). */
export type ShowChange = (c: Change) => void;

/** A piece of an answer other than a change. */
type Plain = Exclude<ShownPart, { kind: 'change' }>;

/** Gives the user's answer to the approval waiting; null when none can be answered (the answer has ended). */
type Decide = ((yes: boolean) => void) | null;

/** A question for the user's yes, before the assistant does something that cannot be undone. */
function Approval({ text, answer, decide }: { text: string; answer?: 'yes' | 'no'; decide: Decide }) {
  return (
    <div className={'ai-approval' + (answer ? ` ${answer}` : '')} role={answer || !decide ? undefined : 'alertdialog'} aria-label="The assistant asks">
      <p>{text}</p>
      {answer ? <b>{answer === 'yes' ? 'You allowed this.' : 'You declined this.'}</b>
        : decide ? (
          <span>
            <button type="button" className="ai-allow" onClick={() => decide(true)}>Allow</button>
            <button type="button" onClick={() => decide(false)}>Don’t</button>
          </span>
        ) : <b>Not answered.</b>}
    </div>
  );
}

/** One piece of an answer, other than a change. */
function Part({ p, decide }: { p: Plain; decide: Decide }) {
  if (p.kind === 'text') return <Markdown text={p.text} className="ai-text" />;
  if (p.kind === 'tool') return <span className="ai-tool">{p.text}</span>;
  if (p.kind === 'approval') return <Approval text={p.text} answer={p.answer} decide={decide} />;
  return <p className={'ai-note' + (p.problem ? ' problem' : '')}>{p.text}</p>;
}

/** The changes Claude made in a row, as a list whose lines show what they name. */
function Changes({ list, onShow }: { list: Change[]; onShow: ShowChange }) {
  return (
    <div className="ai-changes">
      <b>Changes</b>
      <ul>
        {list.map((c, i) => (
          <li key={i}>
            {c.track || c.clip
              ? <button type="button" onClick={() => onShow(c)} data-tip="Show it">{c.text}</button>
              : <span>{c.text}</span>}
          </li>
        ))}
      </ul>
    </div>
  );
}

/** An answer's parts, with each run of changes gathered into one list. */
function partsOf(parts: readonly ShownPart[]): (Plain | { kind: 'changes'; list: Change[] })[] {
  const out: (Plain | { kind: 'changes'; list: Change[] })[] = [];
  for (const p of parts) {
    if (p.kind !== 'change') { out.push(p); continue; }
    const { kind: _k, ...c } = p, last = out[out.length - 1];
    if (last?.kind === 'changes') last.list.push(c);
    else out.push({ kind: 'changes', list: [c] });
  }
  return out;
}

/** A question or an answer. live: the answer still coming. */
function Entry({ e, live, onShow, decide = null }: { e: ShownEntry; live?: boolean; onShow: ShowChange; decide?: Decide }) {
  if (e.role === 'user') return <div className="ai-q">{e.parts.map(p => p.text).join('\n')}</div>;
  return (
    <div className="ai-a">
      {partsOf(e.parts).map((p, i) => (p.kind === 'changes' ? <Changes key={i} list={p.list} onShow={onShow} /> : <Part key={i} p={p} decide={decide} />))}
      {live && <span className="ai-busy">{e.parts.length ? '…' : 'Thinking…'}</span>}
      {!live && e.cost !== undefined && e.cost > 0 && <span className="ai-cost">{costText(e.cost)}</span>}
    </div>
  );
}

/** Clear, which asks once more, as a cleared conversation cannot be brought back. */
export function ClearConversation({ disabled }: { disabled?: boolean }) {
  const [sure, setSure] = useState(false);
  useEffect(() => { if (!sure) return; const t = window.setTimeout(() => setSure(false), 4000); return () => clearTimeout(t); }, [sure]);
  return (
    <button className={'ai-clear' + (sure ? ' sure' : '')} disabled={disabled}
      data-tip="Deletes the conversation from this browser. It cannot be undone."
      onClick={() => { if (sure) { conversation.clear(); setSure(false); } else setSure(true); }}>
      {sure ? 'Really clear?' : 'Clear'}
    </button>
  );
}

/** The panel. onClose hides it; the conversation stays. */
export function AssistantPanel({ loop, onShow, suggest, onClose }: { loop: AssistantLoop; onShow: ShowChange; suggest(): string[]; onClose(): void }) {
  const chat = useSyncExternalStore(conversation.subscribe, () => conversation.get());
  const live = useSyncExternalStore(loop.subscribe, () => loop.live);
  const running = live !== null;
  const [text, setText] = useState('');
  const list = useRef<HTMLDivElement>(null), field = useRef<HTMLTextAreaElement>(null);
  useEffect(() => { field.current?.focus(); }, []);
  // Follows the newest text, unless the user has scrolled up to read
  useEffect(() => {
    const el = list.current;
    if (el && el.scrollHeight - el.scrollTop - el.clientHeight < 120) el.scrollTop = el.scrollHeight;
  }, [chat, live]);
  const send = () => { if (!text.trim() || running) return; void loop.ask(text); setText(''); };

  return (
    <aside className="ai-panel" aria-label="Assistant">
      <header className="ai-head">
        <b>Assistant</b>
        {chat.cost > 0 && <span className="ai-total" data-tip="The estimated cost of the whole conversation, from the tokens the assistant reported.">{costText(chat.cost)}</span>}
        <span className="ai-gap" />
        <ClearConversation disabled={running || !chat.shown.length} />
        <button className="ai-x" aria-label="Close the assistant" data-tip="Close (Ctrl+I). The conversation is kept." onClick={onClose}>×</button>
      </header>
      <div className="ai-list" ref={list}>
        {!chat.shown.length && !live && (
          <p className="ai-hello">Ask how to do something, what a module does, or why something sounds as it does. It sees what you see in the app,
            can read and change your song and its instruments, show you where things are, and play the song. Everything it changes in one answer is one
            step that Undo takes back.</p>
        )}
        {!chat.shown.length && !live && (
          <div className="ai-suggest" aria-label="Suggestions">
            {suggest().map(q => (
              <button key={q} type="button" data-tip="Puts this in the field below, to send as it is or to change first"
                onClick={() => { setText(q); field.current?.focus(); }}>{q}</button>
            ))}
          </div>
        )}
        {chat.shown.map((e, i) => <Entry key={i} e={e} onShow={onShow} />)}
        {live && <Entry e={live} live onShow={onShow} decide={yes => loop.decide(yes)} />}
      </div>
      <form className="ai-ask" onSubmit={e => { e.preventDefault(); send(); }}>
        <textarea ref={field} value={text} rows={3} placeholder="Ask the assistant… (Enter sends, Shift+Enter starts a new line)" aria-label="Ask the assistant"
          onChange={e => setText(e.target.value)}
          onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); send(); } }} />
        {running
          ? <button type="button" className="ai-stop" onClick={() => loop.stop()}>Stop</button>
          : <button type="submit" className="primary" disabled={!text.trim()}>Send</button>}
      </form>
    </aside>
  );
}
