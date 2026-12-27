// The size of the controls that have no zoom of their own: toolbars, menus, dialogs, palettes, the heads of the tracks, the mixer and the assistant's
// panel. It is a setting, put on the page as --ui, which the styles use (35-control-size.css). At its usual size nothing is written there, and the page
// is as it would be without this. What works in pixels with such controls asks controlSize().
import { getSettings, subscribeSettings } from './settings';

/** Whether this browser tells the places of what CSS zoom has made smaller as they are on the screen. Older ones told them as if it had not, and menus would open in wrong places. */
let able: boolean | undefined;

/** Tries it out, with an element nobody sees. */
function measured(): boolean {
  if (typeof document === 'undefined' || !document.body) return false;
  const outer = document.createElement('div'), inner = document.createElement('div');
  outer.style.cssText = 'position:fixed;left:0;top:0;visibility:hidden;zoom:.5';
  inner.style.cssText = 'width:100px;height:1px';
  outer.append(inner);
  document.body.append(outer);
  const { width } = inner.getBoundingClientRect();
  outer.remove();
  return Math.abs(width - 50) < 1;
}

/** Whether controls can have another size in this browser. */
export const canSizeControls = (): boolean => (able ??= measured());

/** The size of the controls now: 1 is the usual one. */
export const controlSize = (): number => (getSettings().controlSize !== 1 && canSizeControls() ? getSettings().controlSize : 1);

/** Puts the chosen size on the page, and any chosen later. Called once, before the app is drawn. */
export function startControlSize() {
  let now = 1;
  const put = () => {
    const size = controlSize(), { style, dataset } = document.documentElement;
    if (size === now) return;
    now = size;
    if (size === 1) { style.removeProperty('--ui'); delete dataset.sized; } else { style.setProperty('--ui', String(size)); dataset.sized = ''; }
  };
  put();
  subscribeSettings(put);
}
