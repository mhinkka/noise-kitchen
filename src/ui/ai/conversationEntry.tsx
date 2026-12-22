// One entry of the conversation with the assistant: a question, or an answer with its work folded, and at its foot a button that copies
// it, what it cost and how long it took.
import { costText } from '../../core/ai/cost';
import { answerText, groupsOf, tookText } from '../../core/ai/workGroups';
import { Part, type Decide, type ShowChange } from './answerParts';
import type { LiveAnswer } from './assistantLoop';
import { CopyAnswer } from './copyAnswer';
import { QuestionEntry, type QuestionEditing } from './questionEntry';
import { WorkGroup } from './workGroup';

/** A question or an answer. live: the answer still coming; editing: for a question that can be changed. */
export function Entry({ e, live, onShow, decide = null, editing }: { e: NonNullable<LiveAnswer>; live?: boolean; onShow: ShowChange; decide?: Decide; editing?: QuestionEditing }) {
  if (e.role === 'user') return <QuestionEntry e={e} editing={editing} />;
  const items = groupsOf(e.parts), last = items[items.length - 1], now = live ? e.doing ?? 'Thinking…' : undefined;
  const foot = live ? '' : [e.cost ? costText(e.cost) : '', tookText(e.ms ?? 0)].filter(Boolean).join(' · '), text = live ? '' : answerText(e.parts);
  return (
    <div className="ai-a">
      {items.map((it, i) => (it.kind === 'work'
        ? <WorkGroup key={i} parts={it.parts} doing={it === last ? now : undefined} onShow={onShow} />
        : <Part key={i} p={it.part} decide={decide} />))}
      {live && last?.kind !== 'work' && <span className="ai-busy">{last?.kind === 'part' && last.part.kind === 'text' && !e.doing ? '…' : now}</span>}
      {(text || foot) && <div className="ai-foot">{text && <CopyAnswer text={text} />}{foot && <span className="ai-cost">{foot}</span>}</div>}
    </div>
  );
}
