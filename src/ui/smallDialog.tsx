// A small dialog that asks one thing and is closed by Esc, its cross or a press beside it. For questions that a view asks.
import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { ResizeGrip } from './dialogResize';

/** The dialog. id: for its title; className: of its own styles; onCancel: closes it without doing anything; buttons: at its bottom, always in sight while what is above them scrolls; resizable: the smallest size it can be given, for one whose size can be changed. */
export function SmallDialog({ id, title, className = '', onCancel, buttons, resizable, children }: { id: string; title: string; className?: string; onCancel(): void; buttons: React.ReactNode; resizable?: { w: number; h: number }; children: React.ReactNode }) {
  const over = useRef<HTMLDivElement>(null);
  useEffect(() => {
    // One may be opened from another: only the last, which is on top, is closed
    const onTop = () => [...document.querySelectorAll('.overlay')].at(-1) === over.current;
    // A field with something typed in it that Esc takes back says so with data-own-esc; the help window over a dialog closes itself
    const own = (e: KeyboardEvent) => e.target instanceof Element && !!e.target.closest('[data-own-esc],.help');
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape' && onTop() && !own(e)) { e.stopPropagation(); onCancel(); } };
    addEventListener('keydown', esc, true);
    return () => removeEventListener('keydown', esc, true);
  }, [onCancel]);
  return createPortal(
    <div className="overlay" ref={over} onPointerDown={e => { if (e.target === e.currentTarget) onCancel(); }}>
      <div className={`lib small ovl ${className}`} role="dialog" aria-modal="true" aria-labelledby={id}>
        <header>
          <h2 id={id}>{title}</h2>
          <button className="close" onClick={onCancel} aria-label="Cancel">×</button>
        </header>
        <section className="lib-one">{children}</section>
        <footer className="about-bar ovl-bar">{buttons}</footer>
        {resizable && <ResizeGrip min={resizable} />}
      </div>
    </div>,
    document.body,
  );
}
