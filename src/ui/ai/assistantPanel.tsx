// The assistant's panel, right of the views: the conversation, a field to ask in, Stop while an answer runs, what each answer cost, and
// Clear. Shown only while there is a key (App.tsx asks aiKey). Claude's text is drawn as Markdown, never as HTML. See "The panel" in docs/ai-plan.md.
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { COMPACT_AT, contextShare, tokensText } from '../../core/ai/context';
import { costText } from '../../core/ai/cost';
import type { ShownEntry, ShownPart } from '../../core/ai/conversation';
import type { Change } from '../../core/ai/operations';
import { Markdown } from '../markdown';
import { clamp } from '../../core/params';
import { useDivider } from '../divider';
import { FoldButton } from '../foldStrip';
import { ASSISTANT_WIDTH, setSettings, useSettings } from '../settings';
import type { AssistantLoop } from './assistantLoop';
import { useAssistantWay } from './assistantAccess';
import { conversation } from './conversationStore';

/** How much of the conversation the assistant reads with each question, against the size at which its older part is summarised. */
function ContextGauge({ tokens }: { tokens: number }) {
  const share = contextShare(tokens), pct = Math.round(share * 100);
  return (
    <span className={'ai-context' + (share >= 0.8 ? ' full' : '')} role="meter" aria-label="Context" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}
      data-tip-title={`Context ${tokensText(tokens)} / ${tokensText(COMPACT_AT)} (${pct}%)`}
      data-tip="How much of this conversation the assistant reads with each question. The more it reads, the more each question costs. When it reaches the limit, the older part is summarised to keep it short; Clear starts afresh.">
      <span className="ai-context-bar"><span style={{ width: `${pct}%` }} /></span>
      {tokensText(tokens)}
    </span>
  );
}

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

/** The widest the panel can be in this window: the views keep some room, unless the window is so narrow that the panel lies over them. */
const widest = () => Math.min(ASSISTANT_WIDTH.max, innerWidth > 1000 ? innerWidth * 0.6 : innerWidth);

/** The width a drag of the panel's left edge gives: wider to the left. */
export const panelWidth = (from: number, px: number, most: number) => clamp(Math.min(from, most) - px, ASSISTANT_WIDTH.min, Math.max(ASSISTANT_WIDTH.min, most));

/**
 * The panel. text: what is typed and not sent; focus: whether typing goes to the field as it opens; onFold folds it away, and the
 * conversation stays.
 */
export function AssistantPanel({ loop, onShow, suggest, text, setText, focus, onFold }: {
  loop: AssistantLoop; onShow: ShowChange; suggest(): string[]; text: string; setText(t: string): void; focus: boolean; onFold(): void;
}) {
  const chat = useSyncExternalStore(conversation.subscribe, () => conversation.get());
  const live = useSyncExternalStore(loop.subscribe, () => loop.live);
  const running = live !== null, way = useAssistantWay();
  const { now: width, bar } = useDivider({
    axis: 'x', value: useSettings().assistantWidth, ...ASSISTANT_WIDTH, step: -24, place: (from, px) => panelWidth(from, px, widest()),
    onSet: w => setSettings({ assistantWidth: Math.round(w) }),
  });
  const list = useRef<HTMLDivElement>(null), field = useRef<HTMLTextAreaElement>(null);
  useEffect(() => { if (focus) field.current?.focus(); }, [focus]);
  // Follows the newest text, unless the user has scrolled up to read
  useEffect(() => {
    const el = list.current;
    if (el && el.scrollHeight - el.scrollTop - el.clientHeight < 120) el.scrollTop = el.scrollHeight;
  }, [chat, live]);
  const send = () => { if (!text.trim() || running) return; void loop.ask(text); setText(''); };

  return (
    <aside className="ai-panel" aria-label="Assistant" style={{ width }}>
      <div {...bar} aria-label="Width of the assistant" aria-valuemin={ASSISTANT_WIDTH.min} aria-valuemax={ASSISTANT_WIDTH.max} aria-valuenow={Math.round(width)}
        data-tip="Drag to make the panel wider or narrower, or use the arrow keys." data-tip-title="Divider" />
      <header className="ai-head">
        <b>Assistant</b>
        {way === 'plan'
          ? <span className="ai-total" data-tip="The assistant uses your Claude plan here: what it does counts toward your plan’s usage limits, with no cost of its own. claude.ai shows how much of them is used.">On your plan</span>
          : <>
            {chat.cost > 0 && <span className="ai-total" data-tip="The estimated cost of the whole conversation, from the tokens the assistant reported.">{costText(chat.cost)}</span>}
            {!!chat.context && <ContextGauge tokens={chat.context} />}
          </>}
        <span className="ai-gap" />
        <ClearConversation disabled={running || !chat.shown.length} />
        <FoldButton title="Assistant" side="right" keys="Ctrl+I" onFold={onFold} />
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
