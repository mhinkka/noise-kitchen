// The line at the foot of a tooltip that says that a click opens properties: of the tooltip itself (TIP_OPENS), or of the control it belongs to (TIP_PRESS).
import { TIP_OPENS, TIP_PRESS } from './tipOpens';

/** That line for the tooltip of an element; nothing where no properties open. touch: a finger opened the tooltip. */
export function OpensHint({ el, touch }: { el: HTMLElement; touch?: boolean }) {
  if (!el.hasAttribute(TIP_OPENS) && !el.hasAttribute(TIP_PRESS)) return null;
  return (
    <div className="tiphint">
      <svg width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M7 3H3v10h10V9M10 2.5h3.5V6M13.5 2.5 8 8" />
      </svg>
      {touch ? 'Tap' : 'Click'} for properties
    </div>
  );
}
