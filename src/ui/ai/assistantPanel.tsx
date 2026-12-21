// The assistant's panel, right of the views: the conversation, a field to ask in, Stop while an answer runs, what each answer cost, and
// Clear. Shown only while there is a key (App.tsx asks aiKey). Claude's text is drawn as Markdown, never as HTML. See "The panel" in docs/ai-plan.md.
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { costText } from '../../core/ai/cost';
import type { ShownEntry, ShownPart } from '../../core/ai/conversation';
import { Markdown } from '../markdown';
import type { AssistantLoop } from './assistantLoop';
import { conversation } from './conversationStore';

/** One piece of an answer. */
function Part({ p }: { p: ShownPart }) {
  if (p.kind === 'text') return <Markdown text={p.text} className="ai-text" />;
  if (p.kind === 'tool') return <span className="ai-tool">{p.text}</span>;
  return <p className={'ai-note' + (p.problem ? ' problem' : '')}>{p.text}</p>;
}

/** A question or an answer. live: the answer still coming. */
function Entry({ e, live }: { e: ShownEntry; live?: boolean }) {
  if (e.role === 'user') return <div className="ai-q">{e.parts.map(p => p.text).join('\n')}</div>;
  return (
    <div className="ai-a">
      {e.parts.map((p, i) => <Part key={i} p={p} />)}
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
export function AssistantPanel({ loop, onClose }: { loop: AssistantLoop; onClose(): void }) {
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
    <aside className="ai-panel" aria-label="Claude assistant">
      <header className="ai-head">
        <b>Claude</b>
        {chat.cost > 0 && <span className="ai-total" data-tip="The estimated cost of the whole conversation, from the tokens Claude reported.">{costText(chat.cost)}</span>}
        <span className="ai-gap" />
        <ClearConversation disabled={running || !chat.shown.length} />
        <button className="ai-x" aria-label="Close the assistant" data-tip="Close (Ctrl+I). The conversation is kept." onClick={onClose}>×</button>
      </header>
      <div className="ai-list" ref={list}>
        {!chat.shown.length && !live && (
          <p className="ai-hello">Ask how to do something, what a module does, or why something sounds as it does. Claude sees what you see in the app,
            can read your song and instruments, and can show you where things are and play the song, but cannot change your music yet.</p>
        )}
        {chat.shown.map((e, i) => <Entry key={i} e={e} />)}
        {live && <Entry e={live} live />}
      </div>
      <form className="ai-ask" onSubmit={e => { e.preventDefault(); send(); }}>
        <textarea ref={field} value={text} rows={3} placeholder="Ask Claude… (Enter sends, Shift+Enter starts a new line)" aria-label="Ask Claude"
          onChange={e => setText(e.target.value)}
          onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); send(); } }} />
        {running
          ? <button type="button" className="ai-stop" onClick={() => loop.stop()}>Stop</button>
          : <button type="submit" className="primary" disabled={!text.trim()}>Send</button>}
      </form>
    </aside>
  );
}
