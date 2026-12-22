// The sound of a tracker's sample, to hear it before it is kept.
import { placeInLoop } from '../../core/loopSound';
import type { TrackerSample } from '../../core/tracker/module';

/** How long a sample with a loop is heard, in seconds. */
const LONG_ENOUGH = 2;

/** A sample as its own pitch plays it, with some rounds of its loop. */
export function soundOf({ data, rate, loop }: TrackerSample): AudioBuffer {
  const length = loop ? Math.max(data.length, Math.round(rate * LONG_ENOUGH)) : data.length, out = new Float32Array(length);
  for (let i = 0; i < length; i++) out[i] = data[loop ? placeInLoop(i, loop) : i] / 32768;
  const buffer = new AudioBuffer({ length, sampleRate: rate });
  buffer.copyToChannel(out, 0);
  return buffer;
}
