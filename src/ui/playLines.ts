// Shows in the picture of a sample where its notes are: a green line for each, or a green loop where they go round it too fast to be followed.
import type { PlayingNote } from '../core/playPlace';

/** The colour of what shows where a sample plays. */
export const PLAYING_COLOR = '#7dff7a';

/** Draws them over a picture of W by H. loop: where the part that repeats begins and ends in it. */
export function drawPlaying(g: CanvasRenderingContext2D, notes: readonly PlayingNote[], W: number, H: number, loop?: readonly [from: number, to: number]) {
  const places = notes.map(n => n.at());
  if (loop && places.includes(null)) {
    g.fillStyle = 'rgba(125,255,122,.3)';
    g.fillRect(loop[0], 0, loop[1] - loop[0], H);
  }
  g.fillStyle = PLAYING_COLOR;
  for (const at of places) if (at !== null) g.fillRect(Math.round(at * W) - 0.75, 0, 1.5, H);
}
