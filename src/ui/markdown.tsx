// Markdown text, such as an instrument's description, drawn with react-markdown. Descriptions arrive in
// share links and files from other people, so the text is never treated as HTML: react-markdown leaves
// raw HTML out and keeps only safe link addresses (no javascript:). Images are left out too, so that
// opening a shared instrument cannot load pictures from other sites. A single line break is kept, as
// typed in the description box (remark-breaks). MarkdownBox limits the height: longer text scrolls, and
// a button opens it whole in a separate dialog (see markdownDialog.tsx).
import { useLayoutEffect, useRef, useState } from 'react';
import ReactMarkdown, { type Components } from 'react-markdown';
import remarkBreaks from 'remark-breaks';

/** Elements Markdown may not draw: pictures from other sites, and their alternatives. */
const LEFT_OUT = ['img'];
/** The remark plugins for every Markdown text: keep single line breaks. */
const PLUGINS = [remarkBreaks];
/** Links open in a new tab, so the rack stays open, without telling the other site where they came from. */
const COMPONENTS: Components = {
  a: ({ node: _node, ...props }) => <a {...props} target="_blank" rel="noopener noreferrer" />,
};

/** Markdown text drawn as formatted text, in an element of the class md (see styles/09-markdown.css). */
export function Markdown({ text, className }: { text: string; className?: string }) {
  return (
    <div className={'md' + (className ? ' ' + className : '')}>
      <ReactMarkdown remarkPlugins={PLUGINS} disallowedElements={LEFT_OUT} unwrapDisallowed components={COMPONENTS}>{text}</ReactMarkdown>
    </div>
  );
}

/** What the button under a long text does, as its tooltip and its name for screen readers. */
const OPEN_LABEL = 'Open in separate dialog';

/** An icon of a window with an arrow out of it: open in a dialog of its own. */
const OpenIcon = () => (
  <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
    <path d="M9 2h5v5M14 2 8 8M12 9.5V13a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1h3.5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

/**
 * Markdown text no taller than its class allows (--md-max, see styles/09-markdown.css): longer text
 * scrolls, and an icon button under it, shown only then, calls onOpen to show it all in a separate
 * dialog. inTooltip: the box is inside the page tooltip, which cannot open over itself, so the button
 * gets the browser's own tooltip there instead.
 */
export function MarkdownBox({ text, className, onOpen, inTooltip }: { text: string; className?: string; onOpen(): void; inTooltip?: boolean }) {
  const scroller = useRef<HTMLDivElement>(null);
  const [cut, setCut] = useState(false);
  // Measured after drawing, and again when the box changes size (a dialog resized, say)
  useLayoutEffect(() => {
    const el = scroller.current;
    if (!el) return;
    const check = () => setCut(el.scrollHeight > el.clientHeight + 1);
    check();
    const ro = new ResizeObserver(check);
    ro.observe(el);
    return () => ro.disconnect();
  }, [text]);
  const tip = inTooltip ? { title: OPEN_LABEL } : { 'data-tip': OPEN_LABEL };
  return (
    <div className={'mdbox' + (className ? ' ' + className : '')}>
      <div ref={scroller} className="mdscroll" tabIndex={cut ? 0 : undefined}><Markdown text={text} /></div>
      {cut && <button type="button" className="mdopen" aria-label={OPEN_LABEL} {...tip} onClick={onOpen}><OpenIcon /></button>}
    </div>
  );
}
