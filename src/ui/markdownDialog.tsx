// A dialog for reading a long Markdown text whole, such as an instrument's description. It opens from
// the "Open in separate dialog" button under a description that scrolls (see MarkdownBox), and can open
// over another dialog: Esc then closes only this one.
import { useEffect, useRef } from 'react';
import { ResizeGrip } from './dialogResize';
import { Markdown } from './markdown';

/** The text to read and its title, as a MarkdownDialog shows it. */
export interface Reading { title: string; text: string }

/** A dialog showing Markdown text, titled with title (or Description). */
export function MarkdownDialog({ title, text, onClose }: Reading & { onClose(): void }) {
  const close = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    close.current?.focus();
    // Caught first and stopped, so a dialog underneath does not close too
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); onClose(); } };
    addEventListener('keydown', esc, true);
    return () => removeEventListener('keydown', esc, true);
  }, [onClose]);
  return (
    <div className="overlay mdd-overlay" onPointerDown={e => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="lib small mdd" role="dialog" aria-modal="true" aria-labelledby="mdd-title">
        <header><h2 id="mdd-title">{title || 'Description'}</h2><button ref={close} className="close" onClick={onClose} aria-label="Close">×</button></header>
        <section className="lib-one mdd-body"><Markdown text={text} /></section>
        <ResizeGrip min={{ w: 320, h: 200 }} />
      </div>
    </div>
  );
}
