// The master limiter: the last node before the speakers, which keeps a loud mix from clipping. An export runs it over the
// finished mix instead, as it needs a moment to open in a new audio context.

/** How late the limiter lets sound out, in seconds: browsers' compressors look this far ahead. */
export const LIMITER_DELAY = 0.006;
/** How long the limiter runs on silence before the mix comes to it, in seconds: it opens in about 0.2 s. */
const WARM_UP = 0.5;
/** Frames a browser computes at a time. The mix starts at a whole number of them, so that none of its samples moves. */
const BLOCK = 128;

/** The limiter, on the audio context given and not connected to anything. */
export const masterLimiter = (ctx: BaseAudioContext) =>
  new DynamicsCompressorNode(ctx, { threshold: -4, knee: 2, ratio: 20, attack: 0.002, release: 0.12 });

/**
 * A mix rendered without the limiter, as it comes out of one that has been running for a while: `length` frames of it, from frame
 * `skip` of what comes out. Without a warm-up a sound at the very start would be too quiet (see decision 86).
 */
export async function limited(mix: AudioBuffer, skip = 0, length = mix.length): Promise<AudioBuffer> {
  const { numberOfChannels, sampleRate } = mix, lead = Math.ceil(WARM_UP * sampleRate / BLOCK) * BLOCK, from = lead + skip;
  const ctx = new OfflineAudioContext({ numberOfChannels, length: from + length, sampleRate });
  const source = new AudioBufferSourceNode(ctx, { buffer: mix });
  source.connect(masterLimiter(ctx)).connect(ctx.destination);
  source.start(lead / sampleRate);
  const buf = await ctx.startRendering(), out = new AudioBuffer({ numberOfChannels, length, sampleRate });
  for (let c = 0; c < numberOfChannels; c++) out.copyToChannel(buf.getChannelData(c).subarray(from), c);
  return out;
}
