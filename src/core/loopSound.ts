// Loops as the browser can play them. It only knows loops that go forwards, and very short ones it may not keep exactly in tune, so a loop
// that goes to and fro, or is short, is written out as a longer one that goes forwards. Pure rules.
import type { Loop } from './wavFile';

/** The shortest loop left to the browser, in seconds. */
export const MIN_LOOP = 0.05;

/** A sound with its loop written out: the channels, and where the loop is in them now. */
export interface LoopedSound { channels: Float32Array[]; from: number; to: number }

/** The loop kept within a sound of n samples; undefined if nothing of it is left. */
export function fitLoop(loop: Loop | undefined, n: number): Loop | undefined {
  if (!loop) return undefined;
  const to = Math.min(loop.to, n);
  return to - loop.from >= 1 ? { ...loop, to } : undefined;
}

/** Writes a loop out, or gives null where the browser can play it as it is. */
export function writeOut(channels: readonly Float32Array[], rate: number, loop: Loop): LoopedSound | null {
  const n = loop.to - loop.from, round = loop.kind === 'both' ? 2 * n : n, times = Math.max(1, Math.ceil((MIN_LOOP * rate) / round));
  if (loop.kind === 'forward' && times === 1) return null;
  const to = loop.from + round * times;
  return {
    from: loop.from, to,
    channels: channels.map(c => {
      const out = new Float32Array(to + 1);
      out.set(c.subarray(0, loop.from));
      for (let i = loop.from; i <= to; i++) out[i] = c[placeInLoop(i, loop)]; // one more than the loop has, for reading between the last two
      return out;
    }),
  };
}

/** Where in the sound itself a sample is that has gone on for i samples, round the loop as often as it takes. To and fro, both ends sound twice, as trackers do. */
export function placeInLoop(i: number, loop: Loop): number {
  if (i < loop.to) return i;
  const n = loop.to - loop.from, k = i - loop.from;
  if (loop.kind === 'forward') return loop.from + (k % n);
  const at = k % (2 * n);
  return at < n ? loop.from + at : loop.to - 1 - (at - n);
}
