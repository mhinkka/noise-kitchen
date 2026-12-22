// How audio parameters follow controls: gliding, so that a change does not click, but not before any sound has been made.

/** How quickly a parameter follows its control unless told otherwise, in seconds: fast, but without clicks. */
export const SMOOTH = 0.012;

/**
 * Glides an audio parameter to a value from audio time `now`. At the very start of an audio context there is nothing to click, and the
 * value holds at once: a glide from what the node was made with would be heard at the start of an export (see decision 86).
 */
export function glide(p: AudioParam, value: number, now: number, time = SMOOTH) {
  if (now === 0) p.setValueAtTime(value, 0); else p.setTargetAtTime(value, now, time);
}
