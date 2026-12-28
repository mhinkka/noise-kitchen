// The master limiter: the last node before the speakers, which keeps a loud mix from clipping. An export runs it over the
// finished mix instead, as it needs a moment to open in a new audio context.
import { peakOf } from '../core/loudness';
import type { Sound } from '../core/sound';

/** How late the limiter lets sound out, in seconds: browsers' compressors look this far ahead. */
export const LIMITER_DELAY = 0.006;
/** How long the limiter runs on silence before the mix comes to it, in seconds: it opens in about 0.2 s. */
const WARM_UP = 0.5;
/** Frames a browser computes at a time. The mix starts at a whole number of them, so that none of its samples moves. */
const BLOCK = 128;

/** The limiter, on the audio context given and not connected to anything. */
export const masterLimiter = (ctx: BaseAudioContext) =>
  new DynamicsCompressorNode(ctx, { threshold: -4, knee: 2, ratio: 20, attack: 0.002, release: 0.12 });

/** The channels of a buffer, as they lie in it. */
const channelsOf = (b: AudioBuffer) => Array.from({ length: b.numberOfChannels }, (_, c) => b.getChannelData(c));

/** A mix as it comes out of a limiter that has had silence for a while: `length` frames of it, from frame `skip` of what comes out. */
async function throughLimiter(mix: AudioBuffer, skip: number, length: number): Promise<Sound> {
  const { numberOfChannels, sampleRate } = mix, lead = Math.ceil(WARM_UP * sampleRate / BLOCK) * BLOCK, from = lead + skip;
  const ctx = new OfflineAudioContext({ numberOfChannels, length: from + length, sampleRate });
  const source = new AudioBufferSourceNode(ctx, { buffer: mix });
  source.connect(masterLimiter(ctx)).connect(ctx.destination);
  source.start(lead / sampleRate);
  return { rate: sampleRate, channels: channelsOf(await ctx.startRendering()).map(c => c.subarray(from, from + length)) };
}

/** Sound that never peaks over this is not held back: a little below the limiter's threshold of −4 dB. */
const QUIET = 0.6;

/** What the limiter does to sound it does not hold back: it makes all of it louder by the same gain, and later by so many frames. */
interface AtRest { gain: number; delay: number }

/** What was found of this browser's limiter, by sample rate. */
const atRest = new Map<number, Promise<AtRest | null>>();

/** Finds that out with a click and some noise, as loud as sound may be here; null for a limiter that does anything more, whose sound is then always taken from it. */
async function measured(rate: number): Promise<AtRest | null> {
  const room = Math.ceil(rate / 20), length = 4 * room, click = BLOCK, test = new AudioBuffer({ numberOfChannels: 2, length, sampleRate: rate });
  let seed = 1;
  const noise = () => { seed = seed * 16807 % 2147483647; return (seed / 1073741824 - 1) * QUIET; };
  channelsOf(test).forEach(x => { x[click] = QUIET; for (let i = room; i < 3 * room; i++) x[i] = noise(); });
  const given = channelsOf(test).map(x => x.slice()), { channels: came } = await throughLimiter(test, 0, length);
  let at = 0;
  for (let i = 0; i < room; i++) if (Math.abs(came[0][i]) > Math.abs(came[0][at])) at = i;
  const gain = came[0][at] / QUIET, delay = at - click;
  const same = delay >= 0 && given.every((x, c) => x.every((v, i) => i + delay >= length || Math.abs(came[c][i + delay] - v * gain) < 1e-6));
  return same ? { gain, delay } : null;
}

/**
 * A mix rendered without the limiter, as it comes out of one that has been running for a while: `length` frames of it, from frame
 * `skip` of what comes out. Without a warm-up a sound at the very start would be too quiet (see decision 86). A quiet mix, as most stems are, is
 * changed in its place, without an audio context and two more copies of it in memory (decision 188): do not use the mix afterwards.
 */
export async function limited(mix: AudioBuffer, skip = 0, length = mix.length): Promise<Sound> {
  const { sampleRate } = mix;
  if (peakOf(channelsOf(mix)) > QUIET) return throughLimiter(mix, skip, length);
  if (!atRest.has(sampleRate)) atRest.set(sampleRate, measured(sampleRate).catch(() => null));
  const rest = await atRest.get(sampleRate)!;
  if (!rest || skip - rest.delay + length > mix.length) return throughLimiter(mix, skip, length);
  const from = Math.max(0, skip - rest.delay), later = Math.max(0, rest.delay - skip);
  return {
    rate: sampleRate, channels: channelsOf(mix).map(all => {
      const x = all.subarray(from, from + length);
      if (later) { x.copyWithin(later, 0); x.fill(0, 0, later); }
      for (let i = 0; i < x.length; i++) x[i] *= rest.gain;
      return x;
    }),
  };
}
