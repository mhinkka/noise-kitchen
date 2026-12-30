// The ? at the right end of every toolbar, which opens the guide of its view, and what finds the one nearest to a place, for the ? key.
import { guideOf, type ViewGuideId } from '../core/viewGuides';
import { helpKey, openHelp, useOpenHelp } from './openHelp';
import { useKeyboardKind } from './shortcuts';

/** The button. section: where in the guide to begin. */
export function ViewHelpButton({ view, section }: { view: ViewGuideId; section?: string }) {
  const open = useOpenHelp(), shows = !!open && helpKey(open) === `view:${view}` && open.section === section, what = section ?? guideOf(view).title, keyboard = useKeyboardKind() !== 'none';
  return (
    <button type="button" className="icon vg-btn" aria-pressed={shows} aria-label={`Guide: ${what}`} title={`Guide: ${what}. How to use it, what every control does${keyboard ? ', and its keyboard shortcuts. The ? key opens it too' : ''}.`}
      onClick={() => openHelp.toggle({ view, section })}>?</button>
  );
}

/** Presses the help button of the toolbar nearest to an element: the one in the smallest part of the page that holds both. */
export function openGuideNear(from: Element | null) {
  for (let at = from; at; at = at.parentElement) {
    const button = [...at.querySelectorAll<HTMLElement>('.vg-btn')].find(b => b.checkVisibility());
    if (button) { button.click(); return; }
  }
}
