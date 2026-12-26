// Selecting several things on a touch screen, which has no Shift or Ctrl to hold: while *Select* is on, a tap adds a clip, a note, a piece, a point or a
// module to those selected, or takes it away. One switch for all views, shown wherever a screen is there to touch. See decision 134.
import { useSyncExternalStore } from 'react';

/** Whether Select is on (Observer). It is not kept over a reload, as a forgotten one would puzzle. */
class SelectMore {
  #on = false;
  readonly #listeners = new Set<() => void>();

  readonly on = () => this.#on;
  readonly subscribe = (cb: () => void) => { this.#listeners.add(cb); return () => { this.#listeners.delete(cb); }; };
  toggle() { this.#on = !this.#on; this.#listeners.forEach(cb => cb()); }
}
const selectMore = new SelectMore();

/** Whether a press adds to the selection: with Shift, Ctrl or ⌘ held, or while Select is on. */
export const addsToSelection = (e: Pick<PointerEvent, 'shiftKey' | 'ctrlKey' | 'metaKey'>) => e.shiftKey || e.ctrlKey || e.metaKey || selectMore.on();

let screen: MediaQueryList | undefined;
/** Also a tablet with a mouse or trackpad, whose screen is still touched. */
const touchScreen = () => (screen ??= matchMedia('(any-pointer:coarse)'));

/** Whether there is a screen to touch. */
export const useTouchThere = () => useSyncExternalStore(cb => { const s = touchScreen(); s.addEventListener('change', cb); return () => s.removeEventListener('change', cb); }, () => touchScreen().matches);

/** The switch, for a toolbar. what: what a tap adds, as in "clips"; box: what a drag does meanwhile, if it selects too. */
export function SelectButton({ what, box = '' }: { what: string; box?: string }) {
  const on = useSyncExternalStore(selectMore.subscribe, selectMore.on);
  return (
    <button className={'tl-metro' + (on ? ' on' : '')} aria-pressed={on} onClick={() => selectMore.toggle()}
      title={on ? `Select is on: a tap adds ${what} to the selection, or takes away.${box && ` ${box}`} Hold a finger on one of them for their menu. Tap here when you are done.`
        : `Select several ${what}: tap here, then each of them. A keyboard does the same with Ctrl held.`}><i className="swled" />Select</button>
  );
}
