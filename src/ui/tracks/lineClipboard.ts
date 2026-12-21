// A copied line, to be put on another knob: as heights, so that it fits any. It is kept until the page is closed.
import type { Line } from '../../core/automation';

let copied: Line | null = null;

/** The app's one clipboard for lines (see toHeights in core/linePoints.ts). */
export const lineClipboard = { write(heights: Line) { copied = heights; }, read: () => copied };
