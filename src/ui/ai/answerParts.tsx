// The pieces an answer of the assistant is drawn with: its text, what it did, a note, what the user sent meanwhile, an approval, and the list of its changes. Claude's
// text is drawn as Markdown, never as HTML.
import type { PlainPart } from '../../core/ai/workGroups';
import type { Change } from '../../core/ai/operations';
import { Markdown } from '../markdown';
import { AttachmentChips } from './attachmentChips';

/** Shows in the app what a change names (a track, a module or a clip). */
export type ShowChange = (c: Change) => void;

/** Gives the user's answer to the approval waiting; null when none can be answered (the answer has ended). */
export type Decide = ((yes: boolean) => void) | null;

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
export function Part({ p, decide }: { p: PlainPart; decide: Decide }) {
  if (p.kind === 'text') return <Markdown text={p.text} className="ai-text" />;
  if (p.kind === 'tool') return <span className="ai-tool">{p.text}</span>;
  if (p.kind === 'guidance') return <div className="ai-q">{p.text}</div>;
  if (p.kind === 'file') return <AttachmentChips files={[{ name: p.text, kind: p.file }]} />;
  if (p.kind === 'approval') return <Approval text={p.text} answer={p.answer} decide={decide} />;
  return <p className={'ai-note' + (p.problem ? ' problem' : '')}>{p.text}</p>;
}

/** The changes Claude made in a row, as a list whose lines show what they name. */
export function Changes({ list, onShow }: { list: Change[]; onShow: ShowChange }) {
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
