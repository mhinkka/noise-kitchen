// How the heads of the tracks fit beside their timelines: whole, compact with more lines, or, on a phone, slim: one line with a name, until
// one of them is unfolded over its row.
import { useSyncExternalStore } from 'react';

/** A layout of the heads, and the width in pixels of what they take at the left of the timeline. */
export interface HeadLayout { kind: 'wide' | 'compact' | 'slim'; width: number }

/** The width of the whole, the compact and the slim head, the last also where there is width to spare, and the width of the view under which each gives way to the next, in pixels. */
const WIDE = 365, COMPACT = 280, SLIM = 124, SLIM_ROOMY = 180, WIDE_FROM = 600, COMPACT_FROM = 440;

/** The layout for a view of some width; 0 stands for one not measured yet. size: that of the controls (ui/controlSize.ts), as smaller heads take less room; phone: whether the window is as small as a phone's, which has slim heads at any size of the controls. */
export function headLayout(view: number, size = 1, phone = false): HeadLayout {
  const small = view > 0 && view < COMPACT_FROM * size;
  if (small || phone) return { kind: 'slim', width: Math.round((small ? SLIM : SLIM_ROOMY) * size) };
  return view > 0 && view < WIDE_FROM * size ? { kind: 'compact', width: Math.round(COMPACT * size) } : { kind: 'wide', width: Math.round(WIDE * size) };
}

let query: MediaQueryList | undefined;
const phoneSized = () => (query ??= matchMedia('(max-width:480px),(max-height:480px)'));

/** Whether the window is as small as that of a phone, upright or held sideways, as a hook. */
export const usePhoneSized = () => useSyncExternalStore(cb => { const w = phoneSized(); w.addEventListener('change', cb); return () => w.removeEventListener('change', cb); }, () => phoneSized().matches);
