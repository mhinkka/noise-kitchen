// The button under an answer of the assistant that copies its text, as Markdown.
import { useEffect, useState } from 'react';
import { copyText } from '../copyText';

/** How long it says what came of it, in milliseconds. */
const SAID_FOR = 2000;

/** The button. text: the Markdown it copies. */
export function CopyAnswer({ text }: { text: string }) {
  const [said, setSaid] = useState('');
  useEffect(() => {
    if (!said) return;
    const t = setTimeout(() => setSaid(''), SAID_FOR);
    return () => clearTimeout(t);
  }, [said]);
  return (
    <button type="button" className="ai-copy" data-tip="Copies the text of this answer to the clipboard, as Markdown"
      onClick={() => void copyText(text).then(ok => setSaid(ok ? 'Copied' : 'Could not copy'))}>
      <svg viewBox="0 0 16 16" width="13" height="13" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" aria-hidden="true"><path d="M5.5 5.5h8v8h-8zM10.5 5.5v-3h-8v8h3" /></svg>
      <span aria-live="polite">{said || 'Copy'}</span>
    </button>
  );
}
