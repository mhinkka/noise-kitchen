// Selecting several things on a touch screen, which has no Shift or Ctrl to hold: while *Select* is on, a tap adds a clip, a note, a piece, a point or a
// module to those selected, or takes it away. One switch for all views, shown wherever a screen is there to touch. See decision 134.
import { useEffect, useSyncExternalStore } from 'react';

/** Whether Select is on (Observer). It is not kept over a reload, as a forgotten one would puzzle. */
class SelectMore {
  #on = false;
  readonly #listeners = new Set<() => void>();

  readonly on = () => this.#on;
  readonly subscribe = (cb: () => void) => { this.#listeners.add(cb); return () => { this.#listeners.delete(cb); }; };
  set(on: boolean) { if (on === this.#on) return; this.#on = on; this.#listeners.forEach(cb => cb()); }
}
const selectMore = new SelectMore();

/** Whether a press adds to the selection: with Shift, Ctrl or ⌘ held, or while Select is on. */
export const addsToSelection = (e: Pick<PointerEvent, 'shiftKey' | 'ctrlKey' | 'metaKey'>) => e.shiftKey || e.ctrlKey || e.metaKey || selectMore.on();

/** Whether a press adds to the selection only because Select is on, with no key held. */
export const selectsByButton = (e: Pick<PointerEvent, 'shiftKey' | 'ctrlKey' | 'metaKey'>) => selectMore.on() && !(e.shiftKey || e.ctrlKey || e.metaKey);

/** Whether Select is on, and what switches it, for a view with a tool that cannot be used at the same time. */
export const useSelecting = () => [useSyncExternalStore(selectMore.subscribe, selectMore.on), setSelecting] as const;
const setSelecting = (on: boolean) => selectMore.set(on);

let screen: MediaQueryList | undefined;
/** Also a tablet with a mouse or trackpad, whose screen is still touched. */
const touchScreen = () => (screen ??= matchMedia('(any-pointer:coarse)'));

/** Whether there is a screen to touch. */
export const useTouchThere = () => useSyncExternalStore(cb => { const s = touchScreen(); s.addEventListener('change', cb); return () => s.removeEventListener('change', cb); }, () => touchScreen().matches);

/** The switch, for the toolbar at the top, as it counts in every view. */
export function SelectButton() {
  const [on, set] = useSelecting();
  return (
    <button className={'tl-metro' + (on ? ' on' : '')} aria-pressed={on} onClick={() => set(!on)}
      title={on ? 'Select is on: a tap adds a clip, note, piece or module to the selection, or takes it away. In the piano roll, drag over an empty place for all in a box. Hold a finger on one of them for their menu. Tap here when you are done.'
        : 'Select several clips, notes, pieces or modules: tap here, then each of them. A keyboard does the same with Ctrl held.'}><i className="swled" />Select</button>
  );
}

/** The same switch in the toolbar of the piano roll, where no screen can be touched and the one at the top is not shown. It goes off as the roll closes. */
export function SelectNotesButton() {
  const [on, set] = useSelecting();
  useEffect(() => () => setSelecting(false), []);
  return (
    <button className={'tl-metro' + (on ? ' on' : '')} aria-pressed={on} onClick={() => set(!on)}
      title={on ? 'Select is on: drag a rectangle around notes to select them, also starting on a note. A click adds a note to the selection or takes it away, and a click on an empty place selects none. Drag a selected note to move them all. Click here to write notes again.'
        : 'Select notes with a rectangle: click here, then drag around them. Without this button, hold Shift or Ctrl while you drag over an empty place.'}><i className="swled" />Select</button>
  );
}
