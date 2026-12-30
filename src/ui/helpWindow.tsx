// The window that documentation opens in, of a module (help.tsx) and of a view (viewHelp.tsx), and the lists of names with their explanations in it.
// It floats over the page and blocks nothing, so that it can stay open while its reader works: it is no dialog, and keys pressed in it, but for Esc,
// do what they do elsewhere. See decision 230.
import { useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ResizeGrip } from './dialogResize';
import { helpPlace } from './helpPlace';
import { helpKey, openHelp, type OpenedHelp } from './openHelp';
import { useKeptScroll } from './viewMemory';

/** Scrolls the text of the window to one of its headings, by its data-section. */
function scrollToSection(body: HTMLElement | null, name: string) {
  const to = [...(body?.querySelectorAll<HTMLElement>('[data-section]') ?? [])].find(x => x.dataset.section === name);
  if (body && to) body.scrollTop += to.getBoundingClientRect().top - body.getBoundingClientRect().top - 4;
}

/** A link in the window to one of its headings. */
export const HeadingLink = ({ to, children }: { to: string; children: React.ReactNode }) => (
  <button type="button" onClick={e => scrollToSection(e.currentTarget.closest('.help')!.querySelector<HTMLElement>('.help-body'), to)}>{children}</button>
);

/** The window. of: what it shows; head: under the title; between: between the head and the text, which scrolls; accent: its colour, and that colour as text. */
export function HelpWindow({ of, title, head, between, accent, children }: {
  of: OpenedHelp; title: string; head?: React.ReactNode; between?: React.ReactNode; accent: { line: string; ink: string }; children: React.ReactNode;
}) {
  const box = useRef<HTMLElement>(null), body = useRef<HTMLDivElement>(null), key = helpKey(of), { section, back } = of;
  // Opened from a dialog, it lies over that
  const [over] = useState(() => !!document.querySelector('.overlay'));
  useLayoutEffect(() => helpPlace.hold(box.current!), []);
  useLayoutEffect(() => {
    const el = box.current!, before = document.activeElement as HTMLElement | null;
    if (!openHelp.now()?.back) body.current!.focus({ preventScroll: true });
    return () => { if (el.contains(document.activeElement) && before?.isConnected) before.focus({ preventScroll: true }); };
  }, []);
  useLayoutEffect(() => {
    if (back) return;
    body.current!.scrollTop = 0;
    if (section) scrollToSection(body.current, section);
  }, [key, section, back]);
  useKeptScroll(body, 'help', key);
  return createPortal(
    <aside className={'help' + (over ? ' over' : '')} ref={box} aria-labelledby="help-title" style={{ '--acc': accent.line, '--acc-ink': accent.ink } as React.CSSProperties}
      onKeyDown={e => { if (e.key === 'Escape') { e.stopPropagation(); openHelp.close(); } }}>
      <header>
        <div><h2 id="help-title">{title}</h2>{head}</div>
        <button className="close" onClick={openHelp.close} aria-label="Close">×</button>
      </header>
      {between}
      <div className="help-body" ref={body} tabIndex={0}>{children}</div>
      <ResizeGrip min={{ w: 300, h: 220 }} />
    </aside>,
    document.body,
  );
}

/** Names with what each is. key: tells them apart. */
export const HelpTerms = ({ of }: { of: readonly { key: string; term: React.ReactNode; text: React.ReactNode }[] }) => (
  <dl>{of.map(x => <div key={x.key}><dt>{x.term}</dt><dd>{x.text}</dd></div>)}</dl>
);

/** The numbered steps of how something is used. */
export const HelpSteps = ({ of }: { of: readonly string[] }) => <ol>{of.map((u, i) => <li key={i}>{u}</li>)}</ol>;
