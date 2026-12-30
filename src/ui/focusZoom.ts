// Keeps an iPhone or iPad from zooming in on a field one types in. Safari does so for text smaller than 16 px and stays there, so that a dialog
// that fitted the screen no longer does. With a largest scale in the page's viewport it leaves the page as it is, while two fingers still zoom,
// as Safari allows that whatever the page says. Other browsers would take pinching away for it, so it is not in index.html. See decision 238.
import { isAppleTouch } from '../audio/device';

/** What a page's viewport says, with the largest scale that keeps Safari from zooming in; what says one already stays as it is. */
export const withoutFocusZoom = (viewport: string) => (/maximum-scale/.test(viewport) ? viewport : `${viewport}, maximum-scale=1`);

/** Tells Safari on an iPhone or iPad not to zoom in on fields. Call once at the start. */
export function keepScaleOnFocus(apple = isAppleTouch()) {
  const meta = apple && document.querySelector<HTMLMetaElement>('meta[name=viewport]');
  if (meta) meta.content = withoutFocusZoom(meta.content);
}
