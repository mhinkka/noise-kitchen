// One entry of the conversation with the assistant: a question, or an answer with its work folded, and at its foot what it cost and how
// long it took.
import { costText } from '../../core/ai/cost';
import { groupsOf, tookText } from '../../core/ai/workGroups';
import { Part, type Decide, type ShowChange } from './answerParts';
import type { LiveAnswer } from './assistantLoop';
import { AttachmentChips } from './attachmentChips';
import { WorkGroup } from './workGroup';

/** A question or an answer. live: the answer still coming. */
export function Entry({ e, live, onShow, decide = null }: { e: NonNullable<LiveAnswer>; live?: boolean; onShow: ShowChange; decide?: Decide }) {
  if (e.role === 'user') {
    const files = e.parts.flatMap(p => (p.kind === 'file' ? [{ name: p.text, kind: p.file }] : []));
    return <div className="ai-q">{e.parts.flatMap(p => (p.kind === 'file' ? [] : [p.text])).join('\n')}<AttachmentChips files={files} /></div>;
  }
  const items = groupsOf(e.parts), last = items[items.length - 1], now = live ? e.doing ?? 'Thinking…' : undefined;
  const foot = live ? '' : [e.cost ? costText(e.cost) : '', tookText(e.ms ?? 0)].filter(Boolean).join(' · ');
  return (
    <div className="ai-a">
      {items.map((it, i) => (it.kind === 'work'
        ? <WorkGroup key={i} parts={it.parts} doing={it === last ? now : undefined} onShow={onShow} />
        : <Part key={i} p={it.part} decide={decide} />))}
      {live && last?.kind !== 'work' && <span className="ai-busy">{last?.kind === 'part' && last.part.kind === 'text' && !e.doing ? '…' : now}</span>}
      {foot && <span className="ai-cost">{foot}</span>}
    </div>
  );
}
