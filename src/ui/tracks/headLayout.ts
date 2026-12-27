// How the heads of the tracks fit beside their timelines: whole, compact with more lines, or, on a phone, above them with the whole width.

/** A layout of the heads, and the width in pixels of what they take at the left of the timeline: 0 when they are above it. */
export interface HeadLayout { kind: 'wide' | 'compact' | 'above'; width: number }

/** The width of the whole and the compact head, and the width of the view under which each gives way to the next, in pixels. */
const WIDE = 365, COMPACT = 280, WIDE_FROM = 600, COMPACT_FROM = 440;

/** The layout for a view of some width; 0 stands for one not measured yet. size: that of the controls (ui/controlSize.ts), as smaller heads take less room. */
export function headLayout(view: number, size = 1): HeadLayout {
  if (view > 0 && view < COMPACT_FROM * size) return { kind: 'above', width: 0 };
  return view > 0 && view < WIDE_FROM * size ? { kind: 'compact', width: Math.round(COMPACT * size) } : { kind: 'wide', width: Math.round(WIDE * size) };
}
