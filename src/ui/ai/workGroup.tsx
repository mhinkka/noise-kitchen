// What the assistant did on the way to its answer, folded under one line that says what it was; a click shows all of it. While it works,
// the line says what it is doing now. See decision 72.
import { useState } from 'react';
import type { ShownPart } from '../../core/ai/conversation';
import { runsOf, workLine } from '../../core/ai/workGroups';
import { Changes, Part, type ShowChange } from './answerParts';

/** A group of work, folded at first. doing: what is under way in it now, if the answer is still coming. */
export function WorkGroup({ parts, doing, onShow }: { parts: ShownPart[]; doing?: string; onShow: ShowChange }) {
  const [open, setOpen] = useState(false), line = workLine(parts);
  return (
    <div className={'ai-work' + (open ? ' open' : '')}>
      <button type="button" className="ai-work-line" aria-expanded={open} onClick={() => setOpen(o => !o)}
        data-tip-title={line} data-tip={open ? 'Click to fold it away.' : 'Click to see all the assistant did here.'}>
        <i aria-hidden="true">▸</i>
        <span>{doing && <em className="ai-busy">{doing}</em>}{doing && ' '}{line}</span>
      </button>
      {open && (
        <div className="ai-work-parts">
          {runsOf(parts).map((p, i) => (p.kind === 'changes' ? <Changes key={i} list={p.list} onShow={onShow} /> : <Part key={i} p={p} decide={null} />))}
        </div>
      )}
    </div>
  );
}
