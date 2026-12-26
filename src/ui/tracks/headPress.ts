// A click on the background of a track's head, beside its buttons and sliders, which selects the track.
import { useRef } from 'react';

/** What of a head has a use of its own, so that a press on it is not one on the background. */
const OWN = 'button,input,select,textarea,label,a,[role=slider],[role=menu],[role=dialog]';

/**
 * The handlers of the head. Both the press and its end must be on the background: a drag of a slider that ends beside it also comes as a click
 * on the head. Menus of the head are drawn over the page, but their clicks reach it as well.
 */
export function useHeadPress(select: () => void) {
  const pressed = useRef(false);
  const onBackground = (e: React.MouseEvent) => e.currentTarget.contains(e.target as Node) && !(e.target as Element).closest(OWN);
  return {
    onPointerDown: (e: React.PointerEvent) => { pressed.current = e.button === 0 && onBackground(e); },
    onClick: (e: React.MouseEvent<HTMLElement>) => {
      if (!pressed.current || !onBackground(e)) return;
      select();
      // The keys that copy and delete a track then mean this one, as after a click on its name
      e.currentTarget.querySelector<HTMLElement>('.trk-name')?.focus({ preventScroll: true });
    },
  };
}
