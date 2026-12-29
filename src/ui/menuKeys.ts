// Moving in menus with the keyboard, the same in all of them: up and down go from entry to entry, Home and End to the first and the last, and left
// and right along a row of small buttons. Enter and Space choose, as on any button. Going into sub-menus and back is with the lists (menuLists.tsx).
import type React from 'react';
import { flushSync } from 'react-dom';
import { besideInRow, firstUnder, headingOver, nextRow } from '../core/menuSteps';

/** What the keys stop at in a list of entries. */
const ENTRIES = 'input.pm-search, [role^=menuitem]';
/** The same in a context menu, which holds other controls too, but not in a sub-menu open from it. Number boxes and sliders use the arrows themselves, so Tab goes to those. */
export const CONTROLS = ':is(button, input:not([type=range], [type=number])):not(.modmenu-childbox *)';
/** What needs the up and down arrows for itself. */
const OWN_ARROWS = 'select, textarea, input:is([type=range], [type=number]), [role=slider]';

/** The entries of root that can have the keyboard now. */
const stopsIn = (root: HTMLElement, which: string) => [...root.querySelectorAll<HTMLElement>(which)].filter(e => !e.matches(':disabled') && e.getClientRects().length > 0);
const middle = (e: HTMLElement) => { const r = e.getBoundingClientRect(); return (r.top + r.bottom) / 2; };

/** Gives the keyboard to the next (step 1) or previous (−1) entry inside root, wrapping around. which: what counts as one. */
export function focusEntry(root: HTMLElement, step: 1 | -1, which = ENTRIES) {
  const all = stopsIn(root, which);
  all[nextRow(all.map(middle), all.indexOf(document.activeElement as HTMLElement), step)]?.focus();
}

/** Gives the keyboard to the first entry of a list just opened, unless something in it has it. byKeys: also to its search box, which on a touch screen would bring up the on-screen keyboard. */
export function focusFirst(root: HTMLElement, byKeys: boolean) {
  if (!root.contains(document.activeElement)) stopsIn(root, byKeys ? ENTRIES : '[role^=menuitem]')[0]?.focus({ preventScroll: true });
}

/** Moves as the key says among the entries of the menu it was pressed in. Tells whether it did. */
export function moveByKey(e: React.KeyboardEvent<HTMLElement>, which = ENTRIES): boolean {
  const at = e.target as HTMLElement, root = e.currentTarget;
  if (e.isDefaultPrevented() || e.ctrlKey || e.metaKey || e.altKey || at.matches(OWN_ARROWS)) return false;
  const across = { ArrowLeft: -1, ArrowRight: 1 }[e.key] as 1 | -1 | undefined, down = { ArrowUp: -1, ArrowDown: 1 }[e.key] as 1 | -1 | undefined;
  if (down) focusEntry(root, down, which);
  else if (at.matches('input:not([type=checkbox])')) return false; // where the others move the cursor
  else if (across) {
    const all = stopsIn(root, which), to = all[besideInRow(all.map(middle), all.indexOf(at), across)];
    if (!to) return false;
    to.focus();
  } else if (e.key === 'Home' || e.key === 'End') stopsIn(root, which).at(e.key === 'Home' ? 0 : -1)?.focus();
  else return false;
  e.preventDefault();
  return true;
}

/**
 * Left and right in a list whose headings fold, as in a tree: right opens a heading and goes to the first entry under it, left goes back to the
 * heading and folds it at once. Each entry has its depth in data-entry. Tells whether it did.
 */
export function moveInTree(e: React.KeyboardEvent<HTMLElement>): boolean {
  const at = (e.target as HTMLElement).closest<HTMLElement>('[data-entry]'), root = e.currentTarget;
  if (!at || (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') || e.ctrlKey || e.metaKey || e.altKey) return false;
  /** The entry that a rule finds from this one. */
  const find = (rule: (depths: readonly number[], at: number) => number) => {
    const all = stopsIn(root, '[data-entry]');
    return all[rule(all.map(x => Number(x.dataset.entry)), all.indexOf(at))] as HTMLElement | undefined;
  };
  const open = at.getAttribute('aria-expanded');
  if (e.key === 'ArrowRight') {
    if (open === 'false') flushSync(() => at.click()); // what is under it must be in the page to go there
    if (open) find(firstUnder)?.focus();
  } else {
    const heading = open === 'true' ? at : find(headingOver);
    heading?.focus(); // before what has the keyboard goes away
    if (heading?.getAttribute('aria-expanded') === 'true') heading.click();
  }
  e.preventDefault();
  return true;
}
