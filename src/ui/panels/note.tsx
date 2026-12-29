// The panel of NOTE (modules/note.ts): its text, and a field to write it in.
import { useState } from 'react';
import { MAX_NOTE } from '../../core/noteText';
import { usePanel } from '../context';
import { Markdown } from '../markdown';
import { WidthEdge } from '../widthEdge';

/** The panel of NOTE. */
export default function NotePanel() {
  const { mod, a } = usePanel(), text = mod.text ?? '';
  /** Whether it is being written on, and whether that has changed anything yet, which is one undo step however much is typed. */
  const [writing, setWriting] = useState<{ changed: boolean } | null>(null);
  const write = () => setWriting({ changed: false });
  return <>
    {writing ? (
      <textarea className="note-text" aria-label="Text of the note" autoFocus maxLength={MAX_NOTE} value={text}
        onPointerDown={e => e.stopPropagation()}
        onChange={e => {
          if (!writing.changed) { a.begin('Wrote on a NOTE'); setWriting({ changed: true }); }
          a.setText(mod.id, e.target.value);
        }}
        onBlur={() => setWriting(null)}
        onKeyDown={e => { if (e.key === 'Escape') { e.stopPropagation(); setWriting(null); } }} />
    ) : (
      <div className="note-text" onDoubleClick={write}>
        {text ? <Markdown text={text} className="note-words" /> : <p className="note-empty">Nothing is written here yet.</p>}
      </div>
    )}
    <button className="tg note-write" data-tip-title={writing ? 'Done' : 'Write'} data-tip={writing ? 'Shows the text as it will be read.' : 'Opens the text to change it. A double click on the paper does the same.'}
      onPointerDown={e => { if (writing) e.preventDefault(); }} onClick={() => (writing ? setWriting(null) : write())}>{writing ? 'Done' : 'Write'}</button>
    <WidthEdge about="Drag this edge to make the note wider or narrower." />
  </>;
}
