// The assistant's panel, right of the views: the conversation, a field to ask in, Stop while an answer runs, what each answer cost, and
// the next steps to ask for, and Clear. Shown only while the assistant is enabled (assistantDock.tsx). See "The panel" in docs/ai-plan.md and
// decision 72.
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { COMPACT_AT, contextShare, tokensText } from '../../core/ai/context';
import type { ShownEntry } from '../../core/ai/conversation';
import { costText } from '../../core/ai/cost';
import { beforeQuestion } from '../../core/ai/editQuestion';
import { clamp } from '../../core/params';
import { useDivider } from '../divider';
import { FoldButton } from '../foldStrip';
import { ASSISTANT_WIDTH, setSettings, useSettings } from '../settings';
import type { ShowChange } from './answerParts';
import { useFileDrop } from '../midiImport/useMidiImport';
import { attach } from './attach';
import { attachments } from './attachmentStore';
import { AskForm } from './askForm';
import { takesNow, useAssistantWay } from './assistantAccess';
import type { AssistantLoop } from './assistantLoop';
import { Entry } from './conversationEntry';
import { conversation } from './conversationStore';
import { draft, useDraftFiles, useDraftText } from './draft';
import { SuggestionButtons } from './suggestionButtons';
import { WaitingGuidance } from './waitingGuidance';
import type { QuestionEditing } from './questionEntry';
import { useKeptScroll } from '../viewMemory';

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

/** Clear, which asks once more, as a cleared conversation cannot be brought back. */
export function ClearConversation({ disabled }: { disabled?: boolean }) {
  const [sure, setSure] = useState(false);
  useEffect(() => { if (!sure) return; const t = window.setTimeout(() => setSure(false), 4000); return () => clearTimeout(t); }, [sure]);
  return (
    <button className={'ai-clear' + (sure ? ' sure' : '')} disabled={disabled}
      data-tip="Deletes the conversation and the files attached to it from this browser. It cannot be undone."
      onClick={() => { if (sure) { conversation.clear(); attachments.clear(); setSure(false); } else setSure(true); }}>
      {sure ? 'Really clear?' : 'Clear'}
    </button>
  );
}

/** Keeps the end of the conversation in sight, if it was. */
const follow = (el: HTMLElement) => { if (el.scrollHeight - el.scrollTop - el.clientHeight < 120) el.scrollTop = el.scrollHeight; };

/** The widest the panel can be in this window: the views keep some room, unless the window is so narrow that the panel lies over them. */
const widest = () => Math.min(ASSISTANT_WIDTH.max, innerWidth > 1000 ? innerWidth * 0.6 : innerWidth);

/** The width a drag of the panel's left edge gives: wider to the left. */
export const panelWidth = (from: number, px: number, most: number) => clamp(Math.min(from, most) - px, ASSISTANT_WIDTH.min, Math.max(ASSISTANT_WIDTH.min, most));

/**
 * The panel. suggest: what to ask in an empty conversation; suggestAfter: what to go on with after an answer that offered nothing itself,
 * told whether it changed the song. focus: whether typing goes to the field as it opens; onFold folds it away, and the
 * conversation stays.
 */
export function AssistantPanel({ loop, onShow, suggest, suggestAfter, focus, onFold }: {
  loop: AssistantLoop; onShow: ShowChange; suggest(): string[]; suggestAfter(changed: boolean): string[]; focus: boolean; onFold(): void;
}) {
  const chat = useSyncExternalStore(conversation.subscribe, () => conversation.get());
  const live = useSyncExternalStore(loop.subscribe, () => loop.live);
  const waiting = useSyncExternalStore(loop.guidance.subscribe, () => loop.guidance.waiting);
  const running = live !== null, way = useAssistantWay(), text = useDraftText(), attached = useDraftFiles(), typed = !!text.trim() || attached.length > 0;
  const { assistantWidth, aiNextSteps } = useSettings();
  const { now: width, bar } = useDivider({
    axis: 'x', value: assistantWidth, ...ASSISTANT_WIDTH, step: -24, place: (from, px) => panelWidth(from, px, widest()),
    onSet: w => setSettings({ assistantWidth: Math.round(w) }),
    label: 'Width of the assistant', tip: 'Drag to make the panel wider or narrower, or use the arrow keys.',
  });
  const list = useRef<HTMLDivElement>(null), field = useRef<HTMLTextAreaElement>(null);
  // Follows the newest text, unless the user has scrolled up to read
  useEffect(() => { if (list.current) follow(list.current); }, [chat, live, waiting]);
  // Also as the field under it is made higher
  useEffect(() => {
    const el = list.current;
    if (!el) return;
    let high = el.clientHeight;
    const watch = new ResizeObserver(() => { if (el.clientHeight !== high) { high = el.clientHeight; follow(el); } });
    watch.observe(el);
    return () => watch.disconnect();
  }, []);
  useKeptScroll(list, 'assistant');
  /** Puts a suggestion in the field, after what is typed there. */
  const fill = (q: string) => { draft.add(q); field.current?.focus(); };
  const onFiles = (files: readonly File[]) => void attach(files, draft, attachments, { waiting: () => loop.guidance.waiting.flatMap(w => w.files), takes: takesNow() });
  const drop = useFileDrop((_f, _at, all) => onFiles(all));
  // Only the newest answer offers next steps, and only if it ended well
  const newest = running ? undefined : chat.shown[chat.shown.length - 1], offered = aiNextSteps ? newest?.next : undefined;
  const next = offered && newest ? (offered.length ? offered : suggestAfter(newest.parts.some(p => p.kind === 'change'))) : [];
  const goOn = (q: string) => { if (typed) fill(q); else void loop.ask(q); };

  const [edited, setEdited] = useState<ShownEntry | null>(null);
  // The questions that can be asked again; while an answer comes, only the one it answers
  const changeable = useMemo(() => {
    const asked = chat.shown.filter(e => e.role === 'user');
    return new Set((running ? asked.slice(-1) : asked).filter(e => beforeQuestion(chat, e)));
  }, [chat, running]);
  const editingOf = (e: ShownEntry): QuestionEditing | undefined => (!changeable.has(e) ? undefined : {
    open: edited === e, running, answered: chat.shown[chat.shown.length - 1] !== e,
    onOpen: () => setEdited(e), onClose: () => { setEdited(null); field.current?.focus(); },
    onSend: t => { setEdited(null); void loop.resend(e, t); },
  });

  return (
    <aside className={'ai-panel' + (drop.over ? ' dropping' : '')} aria-label="Assistant" style={{ width }} {...drop.on}>
      <div {...bar} />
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
          <SuggestionButtons list={suggest()} label="Suggestions" tip="Puts this in the field below, to send as it is or to change first" onPick={fill} />
        )}
        {/* One list, so that a group of work opened while it was made stays open once the answer is kept */}
        {(live ? [...chat.shown, live] : chat.shown).map((e, i) => (
          <Entry key={i} e={e} live={e === live} onShow={onShow} decide={e === live ? yes => loop.decide(yes) : null} editing={editingOf(e)} />
        ))}
        <WaitingGuidance queue={loop.guidance} />
        <SuggestionButtons list={next} label="Next steps" tip={typed ? 'Adds this to what you have typed' : 'Asks this'} onPick={goOn} />
      </div>
      <AskForm loop={loop} running={running} focus={focus} field={field} onFiles={onFiles} />
    </aside>
  );
}
