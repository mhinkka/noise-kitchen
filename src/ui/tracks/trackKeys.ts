// The keys for whole tracks and for the clipboard of the tracks view. useClips.ts has those for clips.
import type { TrackActions } from './trackHeader';

/** What the keys work on. */
export interface TrackKeyTargets {
  /** The track on show, which a paste goes to or after. */
  shownId: string;
  /** Whether clips are selected, which are then copied rather than the track. */
  clipsSelected: boolean;
  actions: TrackActions;
  copyClips(cut: boolean): void;
  /** Pastes what was copied, on or after a track. linked: clips are to stay the same as those copied. */
  paste(trackId: string, linked?: boolean): void;
}

/** Carries out a key pressed in the tracks view. Returns whether it was one of these. */
export function trackKey(e: React.KeyboardEvent, { shownId, clipsSelected, actions, copyClips, paste }: TrackKeyTargets): boolean {
  const target = e.target as HTMLElement;
  if (target.closest('input,select,textarea,[role=menu],[role=dialog],.pal')) return false;
  // On the name or the grip of a track, the keys mean that track
  const on = target.closest('.trk-name,.trk-grip')?.closest<HTMLElement>('[data-track]')?.dataset.track;
  const k = e.key.toLowerCase();
  if (!(e.ctrlKey || e.metaKey)) {
    if ((k !== 'delete' && k !== 'backspace') || !on) return false;
    actions.onRemove(on);
    return true;
  }
  if ((e.shiftKey && k !== 'v') || e.altKey || (k !== 'v' && getSelection()?.toString())) return false;
  if (k === 'v') paste(on ?? shownId, e.shiftKey);
  else if (k === 'd' && on) actions.onDuplicate(on);
  else if (k === 'c' || k === 'x') {
    if (clipsSelected && !on) copyClips(k === 'x');
    else if (k === 'c') actions.onCopy(on ?? shownId);
    else if (on) actions.onCut(on);
    else return false;
  } else return false;
  return true;
}
