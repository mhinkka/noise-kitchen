// Moving dialogs: dragging a dialog's header (anywhere but its buttons, fields and links) moves the
// dialog around the window. One listener on the document serves every dialog, present and future, so
// the dialogs themselves need no code for it. The position is not kept: a dialog opens centred again.
// Also pins a dialog's top where it is, so that a change of size, as when another tab is chosen, only moves its bottom (pinDialogTop).

/** The header of an open modal dialog, or of the help window: what can be dragged. */
const HEADER = '[role=dialog][aria-modal="true"] > header, .help > header';
/** Controls inside a header keep their own clicks and drags. */
const CONTROLS = 'button, input, select, textarea, a, label, [role=button], [contenteditable]';
/** How much of a dialog must stay inside the window, in pixels, so it can always be dragged back. */
const KEEP = 60;

/**
 * Where a dialog may be moved to: its offset from where it opened, kept so that at least KEEP pixels
 * of it stay inside the window across, and its header stays inside it top to bottom.
 * start: the dialog's place when the drag began, at offset (ox, oy); (dx, dy): how far the pointer moved.
 */
export function clampDialogOffset(start: { left: number; top: number; width: number }, ox: number, oy: number, dx: number, dy: number,
  win: { width: number; height: number }) {
  const left = Math.min(Math.max(start.left + dx, KEEP - start.width), win.width - KEEP);
  const top = Math.min(Math.max(start.top + dy, 0), win.height - KEEP);
  return { x: ox + left - start.left, y: oy + top - start.top };
}

/** The overlay's padding: how far a pinned dialog's bottom stays from the window's, in pixels. */
const EDGE = 16;
/** The least height a pinned dialog keeps, in pixels: one pinned lower moves up to have it. */
const MIN_PINNED = 240;

/** Where a dialog is pinned: at its top, unless that leaves it less than MIN_PINNED of the window, never above the window's top. */
export const pinnedTop = (top: number, winHeight: number) => Math.max(0, Math.min(top, winHeight - MIN_PINNED - EDGE));

/**
 * Pins a dialog's top at `top` (see pinnedTop), so that when its content changes only its bottom moves. It stays no taller than
 * the window below it, scrolling inside. A dialog resized by hand (with a height of its own) keeps its size and is left alone.
 */
export function pinDialogTop(dialog: HTMLElement, top: number) {
  if (dialog.style.height) return;
  const at = pinnedTop(top, innerHeight), y = offsetOf(dialog).y, overlay = dialog.parentElement?.getBoundingClientRect().top ?? 0;
  // The overlay centres dialogs; aligned to its top instead, the margin places the dialog and dragging's offset still applies
  Object.assign(dialog.style, { alignSelf: 'start', marginTop: `${at - overlay - EDGE - y}px`, maxHeight: `min(88vh, 900px, calc(100dvh - ${at + EDGE}px))` });
}

/** The offset a dialog was moved by so far, from its style. */
export function offsetOf(el: HTMLElement) {
  const [x = 0, y = 0] = (el.style.translate || '').split(' ').map(v => parseFloat(v) || 0);
  return { x, y };
}

/** Starts listening for header drags on every dialog. Call once, at start-up. */
export function installDialogDrag() {
  document.addEventListener('pointerdown', e => {
    if (e.button !== 0 || !(e.target instanceof Element)) return;
    const header = e.target.closest<HTMLElement>(HEADER);
    if (!header || e.target.closest(CONTROLS)) return;
    const dialog = header.parentElement!;
    const start = dialog.getBoundingClientRect(), o = offsetOf(dialog), x0 = e.clientX, y0 = e.clientY;
    e.preventDefault(); // no text selection while dragging
    header.setPointerCapture(e.pointerId);
    const move = (m: PointerEvent) => {
      const p = clampDialogOffset(start, o.x, o.y, m.clientX - x0, m.clientY - y0, { width: innerWidth, height: innerHeight });
      dialog.style.translate = `${p.x}px ${p.y}px`;
    };
    const end = () => {
      header.removeEventListener('pointermove', move);
      header.removeEventListener('pointerup', end);
      header.removeEventListener('pointercancel', end);
    };
    header.addEventListener('pointermove', move);
    header.addEventListener('pointerup', end);
    header.addEventListener('pointercancel', end);
  });
}
