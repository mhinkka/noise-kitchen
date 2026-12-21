// The clipboard of the tracks view: a track, or clips. It is kept in this browser's storage, so that a copy can be pasted
// into another song, in another tab, or after a reload.
import { sanitizeCopied, type Copied } from '../../core/trackCopy';

const KEY = 'modsynth.trackclip.v1';

class TrackClipboard {
  /** What was copied last here, for when the storage has no room for it. */
  private own: Copied | null = null;

  write(c: Copied) {
    this.own = c;
    try { localStorage.setItem(KEY, JSON.stringify(c)); } catch {
      // Too big, as a track with recorded samples may be: what was there before must not come back in its place
      try { localStorage.removeItem(KEY); } catch { /* storage unavailable */ }
    }
  }

  /** What was copied last, or null. */
  read(): Copied | null {
    try {
      const kept = localStorage.getItem(KEY);
      if (kept) return sanitizeCopied(JSON.parse(kept)) ?? this.own;
    } catch { /* storage unavailable or broken */ }
    return this.own;
  }
}

/** The app's one clipboard for tracks and clips. */
export const trackClipboard = new TrackClipboard();
