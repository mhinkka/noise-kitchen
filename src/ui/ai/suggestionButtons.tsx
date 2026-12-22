// Things to ask the assistant, as buttons: the examples of an empty conversation, and the next steps after an answer.

/** The buttons. label: what they are, for a screen reader; tip: what a click does. */
export function SuggestionButtons({ list, label, tip, onPick }: { list: readonly string[]; label: string; tip: string; onPick(text: string): void }) {
  if (!list.length) return null;
  return (
    <div className="ai-suggest" role="group" aria-label={label}>
      {list.map(q => <button key={q} type="button" data-tip={tip} onClick={() => onPick(q)}>{q}</button>)}
    </div>
  );
}
