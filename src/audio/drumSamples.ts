// Samples as KIT plays them: their channels, copied to be handed to the audio thread, and no longer than a drum needs to be.
import { zoneSounds } from './zoneSounds';

/** A sample for KitDsp: at most two channels, and their rate. One without channels is not in this browser: the drum then has its own sound. */
export interface DrumSample { id: string; rate: number; channels: Float32Array[] }

/** How much of a sample a drum plays, in seconds: each is one more copy in memory. */
export const MOST_DRUM_SECS = 10;
/** How long one that is cut there fades, in seconds. */
const FADE = 0.05;

/** Fades out the end of a channel, in place, and gives it back. */
export function fadedEnd(x: Float32Array, rate: number): Float32Array {
  for (let i = 1, n = Math.min(x.length, Math.round(FADE * rate)); i <= n; i++) x[x.length - i] *= (i - 1) / n;
  return x;
}

/** The first seconds of a channel, by itself in memory, fading out at the end if there was more. */
export function drumPart(channel: Float32Array, rate: number): Float32Array {
  const most = Math.round(MOST_DRUM_SECS * rate), part = channel.slice(0, most);
  return channel.length > most ? fadedEnd(part, rate) : part;
}

/** A sample of this browser, ready for a kit. */
export async function drumSample(ctx: BaseAudioContext, id: string): Promise<DrumSample> {
  const buffer = (await zoneSounds.sample(ctx, id).catch(() => null))?.buffer;
  if (!buffer) return { id, rate: ctx.sampleRate, channels: [] };
  return { id, rate: buffer.sampleRate, channels: Array.from({ length: Math.min(2, buffer.numberOfChannels) }, (_, i) => drumPart(buffer.getChannelData(i), buffer.sampleRate)) };
}
