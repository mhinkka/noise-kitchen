// A grip in a dialog's bottom-right corner that resizes the dialog. Dialogs sit centred in the window,
// so as the size changes the dialog is also shifted by half the change: its top-left corner stays put
// and the corner follows the pointer. Works with moving the dialog by its header (dialogDrag.ts),
// which uses the same offset. The size is not kept: a dialog opens at its usual size again.
import { offsetOf } from './dialogDrag';

/** The dialog's size for a drag that moved (dx, dy): at least min, and kept inside the window (8 px margin). */
export function resizeBox(start: { left: number; top: number; width: number; height: number }, dx: number, dy: number,
  min: { w: number; h: number }, win: { width: number; height: number }) {
  const room = (lo: number, hi: number) => Math.max(lo, hi); // when the window is too small, the minimum wins
  return {
    w: Math.min(Math.max(min.w, start.width + dx), room(min.w, win.width - start.left - 8)),
    h: Math.min(Math.max(min.h, start.height + dy), room(min.h, win.height - start.top - 8)),
  };
}

/** The grip; put it last inside the dialog element. min: the smallest size the dialog can take, in pixels. */
export function ResizeGrip({ min = { w: 360, h: 320 } }: { min?: { w: number; h: number } }) {
  return (
    <span className="resize-grip" aria-hidden="true" title="Drag to resize"
      onPointerDown={e => {
        if (e.button !== 0) return;
        const dialog = e.currentTarget.closest<HTMLElement>('[role=dialog],.help');
        if (!dialog) return;
        e.preventDefault();
        e.stopPropagation();
        // The help window stands where it is put, so its corner alone moves
        const shift = dialog.closest('.overlay') ? 0.5 : 0;
        const grip = e.currentTarget, start = dialog.getBoundingClientRect(), o = offsetOf(dialog), x0 = e.clientX, y0 = e.clientY;
        grip.setPointerCapture(e.pointerId);
        const move = (m: PointerEvent) => {
          const { w, h } = resizeBox(start, m.clientX - x0, m.clientY - y0, min, { width: innerWidth, height: innerHeight });
          Object.assign(dialog.style, { width: w + 'px', height: h + 'px', maxWidth: 'none', maxHeight: 'none' });
          dialog.style.translate = `${o.x + (w - start.width) * shift}px ${o.y + (h - start.height) * shift}px`;
        };
        const end = () => { grip.removeEventListener('pointermove', move); grip.removeEventListener('pointerup', end); grip.removeEventListener('pointercancel', end); };
        grip.addEventListener('pointermove', move);
        grip.addEventListener('pointerup', end);
        grip.addEventListener('pointercancel', end);
      }} />
  );
}
