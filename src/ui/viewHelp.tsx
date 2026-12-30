// The guides of the views: how to use each, what every control does, and its shortcuts, written for the keyboard at hand and left out where there is none.
// The texts are in core/viewGuides/. A ? in every toolbar opens the guide of its view, and so does the ? key. See decision 229.
import { useEffect, useRef } from 'react';
import { keyCaps, shortcutsIn } from '../core/shortcuts';
import { guideOf, VIEW_GUIDES, type ViewGuide, type ViewGuideId } from '../core/viewGuides';
import type { GuideGroup, KeyGroup } from '../core/viewGuides/types';
import { HeadingLink, HelpSteps, HelpTerms, HelpWindow } from './helpWindow';
import { openHelp, type OpenedHelp } from './openHelp';
import { useTouchThere } from './selectMore';
import { useKeyboardKind } from './shortcuts';
import { Tabs, tabPanelProps } from './tabs';
import { openGuideNear } from './viewHelpButton';

const TABS = VIEW_GUIDES.map(g => ({ id: g.id, label: g.title }));
/** Where the ? key is typed, or belongs to something that is open. */
const TAKEN = 'input,textarea,select,[contenteditable=true],[role=dialog],[role=menu],.modmenu';

/** Shortcuts that do the same, as key caps. */
function Keys({ of }: { of: readonly string[] }) {
  const on = useKeyboardKind();
  return (
    <span className="vg-keys">
      {of.map(keys => <span key={keys} className="vg-combo">{keyCaps(keys, on).map((k, i) => (k.cap ? <kbd key={i}>{k.text}</kbd> : <span key={i}>{k.text}</span>))}</span>)}
    </span>
  );
}

const Controls = ({ title, entries, text }: GuideGroup & { text(t: string): string }) => (
  <section data-section={title}><h4>{title}</h4><HelpTerms of={entries.map(x => ({ key: x.name, term: x.name, text: text(x.text) }))} /></section>
);
const Shortcuts = ({ title, entries }: KeyGroup) => (
  <section><h4>{title}</h4><HelpTerms of={entries.map((x, i) => ({ key: `${i}`, term: <Keys of={x.keys} />, text: x.does }))} /></section>
);

/** The guide of one view. */
function Guide({ of: g }: { of: ViewGuide }) {
  const kind = useKeyboardKind(), text = (t: string) => shortcutsIn(t, kind), touch = useTouchThere();
  return (
    <>
      <p className="about">{text(g.about)}</p>
      {touch && <p className="vg-touch">On a touch screen, tap where this says click. Where it says right-click or double-click, hold a finger, and choose from the menu.</p>}
      <h3 data-section="basics">How to use it</h3>
      <HelpSteps of={g.usage.map(text)} />
      <h3 data-section="controls">Controls</h3>
      {g.controls.map(x => <Controls key={x.title} {...x} text={text} />)}
      {kind !== 'none' && <>
        <h3 data-section="keys">Keyboard shortcuts</h3>
        {g.keys.map(x => <Shortcuts key={x.title} {...x} />)}
      </>}
    </>
  );
}

/** The window with a tab for each view. */
export function ViewGuideWindow({ of, id }: { of: OpenedHelp; id: ViewGuideId }) {
  const keyboard = useKeyboardKind() !== 'none';
  return (
    <HelpWindow of={of} title="Guide" accent={{ line: 'var(--accent)', ink: 'var(--accent-ink)' }} between={
      <div className="vg-top">
        <Tabs tabs={TABS} value={id} onChange={(to: ViewGuideId) => openHelp.open({ view: to })} idBase="vg" label="Views" />
        <nav className="vg-jump" aria-label="In this guide">
          <HeadingLink to="basics">How to use it</HeadingLink>
          <HeadingLink to="controls">Controls</HeadingLink>
          {keyboard && <HeadingLink to="keys">Keyboard shortcuts</HeadingLink>}
        </nav>
      </div>
    }>
      <div {...tabPanelProps('vg', id)}><Guide of={guideOf(id)} /></div>
    </HelpWindow>
  );
}

/** Makes the ? key open a guide: that of the view with the keyboard, or else the one pressed last. In the help window, or for the guide that shows, it closes it. */
export function useGuideKey() {
  const pressed = useRef<Element | null>(null);
  useEffect(() => {
    // A press on the help window tells nothing of the view at work
    const press = (e: PointerEvent) => { const at = e.target as Element | null; if (!at?.closest('.help')) pressed.current = at; };
    const key = (e: KeyboardEvent) => {
      const target = e.target as Element | null, { current: last } = pressed;
      if (e.key !== '?' || e.repeat || e.ctrlKey || e.metaKey || target?.closest?.(TAKEN) || document.querySelector('.overlay')) return;
      e.preventDefault();
      if (target?.closest?.('.help')) { openHelp.close(); return; }
      openGuideNear(target && target !== document.body ? target : last?.isConnected ? last : document.body);
    };
    addEventListener('pointerdown', press, true);
    addEventListener('keydown', key);
    return () => { removeEventListener('pointerdown', press, true); removeEventListener('keydown', key); };
  }, []);
}
