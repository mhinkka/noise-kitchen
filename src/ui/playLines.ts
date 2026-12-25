// Shows in the picture of a sample where its notes are: a green line for each, or a green loop where they go round it too fast to be followed.
import type { PlayingNote } from '../core/playPlace';
import { colors } from './themes';
import { faded } from '../core/themes';


/** Draws them over a picture of W by H. loop: where the part that repeats begins and ends in it. */
export function drawPlaying(g: CanvasRenderingContext2D, notes: readonly PlayingNote[], W: number, H: number, loop?: readonly [from: number, to: number]) {
  const places = notes.map(n => n.at());
  if (loop && places.includes(null)) {
    g.fillStyle = faded(colors().on, .3);
    g.fillRect(loop[0], 0, loop[1] - loop[0], H);
  }
  g.fillStyle = colors().on;
  for (const at of places) if (at !== null) g.fillRect(Math.round(at * W) - 0.75, 0, 1.5, H);
}
