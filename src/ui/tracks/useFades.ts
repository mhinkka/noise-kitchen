// What dragging the handles of a recording's fades does, and the arrow keys on them (see clipFades.tsx). A drag is a draft, and one undo step when dropped.
import type { AudioClip } from '../../core/audioClips';
import { fadesOf, withFades } from '../../core/clipFades';
import { putClip } from '../../core/song';
import { beatsBack, beatsIn, secondsBetween, type Tempo } from '../../core/songTime';
import type { FadeEnd, FadeHandlers } from './clipFades';
import { pressDrag } from './pressDrag';
import type { Draft, SongEdits } from './songEdits';
import { addsToSelection } from '../selectMore';
import type { TimelineView } from './useClips';

/** How much an arrow key changes a fade, in seconds, and with Shift. */
const KEY_STEP = 0.05, KEY_LEAP = 0.5;

/** The beat a fade reaches from its corner of the clip. */
const tipOf = (t: Tempo, corner: number, secs: number, end: FadeEnd) => (end === 'in' ? corner + beatsIn(t, corner, secs) : corner - beatsBack(t, corner, secs));

/** The handlers. selected, select: the clips selected, one of which a drag makes the clip it is on. */
export function useFades({ tempo, edits, draft, view, selected, select }: {
  tempo: Tempo; edits: SongEdits; draft: Draft; view: TimelineView; selected: readonly string[]; select(ids: readonly string[]): void;
}): FadeHandlers {
  /** The clip with a fade this long, up to where the other one begins. */
  const faded = (clip: AudioClip, end: FadeEnd, secs: number) => {
    const room = secondsBetween(tempo, clip.start, clip.start + clip.length) - fadesOf(clip, tempo)[end === 'in' ? 'out' : 'in'];
    return withFades(clip, { [end]: Math.min(room, Math.max(0, secs)) });
  };
  const label = (end: FadeEnd) => `Changed the fade ${end} of a recording`;

  return {
    fadeDown: (e, trackId, clip, end) => {
      if (e.button !== 0 || !e.isPrimary) return;
      if (addsToSelection(e) || (e.pointerType !== 'mouse' && !selected.includes(clip.id))) return; // a press on the clip itself
      e.stopPropagation();
      select([clip.id]);
      const was = fadesOf(clip, tempo)[end], beat0 = view.beatAt(e.clientX);
      const corner = end === 'in' ? clip.start : clip.start + clip.length;
      pressDrag(e, {
        scroller: view.scroller, inset: view.inset,
        move: p => {
          // From where the fade ends now, by as much time as the pointer went
          const by = view.beatAt(p.clientX) - beat0, tip = tipOf(tempo, corner, was, end) + by;
          const secs = end === 'in' ? secondsBetween(tempo, corner, tip) : secondsBetween(tempo, tip, corner);
          const next = faded(clip, end, secs);
          draft.preview(next === clip ? null : s => putClip(s, trackId, next));
        },
        // The keyboard goes to the clip, so that Delete and Ctrl+E mean it
        click: () => view.focus(clip.id),
        drop: () => { draft.commit(label(end)); view.focus(clip.id); },
        cancel: () => draft.preview(null),
      });
    },
    fadeKey: (e, trackId, clip, end) => {
      const way = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[e.key];
      if (!way || e.ctrlKey || e.metaKey || e.altKey) return;
      e.preventDefault();
      // Left and right move the handle, so for a fade out left makes it longer; up and down go by its length
      const longer = end === 'out' && (e.key === 'ArrowLeft' || e.key === 'ArrowRight') ? -way : way;
      const next = faded(clip, end, fadesOf(clip, tempo)[end] + longer * (e.shiftKey ? KEY_LEAP : KEY_STEP));
      if (next === clip) return;
      // Holding the key down is one undo step
      if (e.repeat) edits.set(s => putClip(s, trackId, next)); else edits.change(s => putClip(s, trackId, next), label(end));
    },
  };
}
