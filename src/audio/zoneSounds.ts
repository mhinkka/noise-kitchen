// The sounds of MULTI's zones, ready to play: samples read from their WAV files at the files' own rate, so that loops keep their exact length,
// and loops written out where the browser cannot play them as they are (core/loopSound.ts). All MULTIs and all their voices share them.
import { fitLoop, writeOut } from '../core/loopSound';
import { soundFileFacts } from '../core/soundFile';
import { readWav, type Loop } from '../core/wavFile';
import { getBuffer, isBuiltin, loadedSample } from './samples';

/** A sample as it is, before any loop. scale: how many samples of the buffer make one of the file, 1 for those read as they are. */
interface Plain { buffer: AudioBuffer; scale: number }

/** A zone's sound. loop: where it goes round in the buffer, in seconds; source: that loop in the sample itself, in samples of the buffer. secs: the length of the sample. */
export interface ZoneSound { buffer: AudioBuffer; secs: number; loop?: { from: number; to: number }; source?: Loop }

/** The sample rates every browser can keep a sound at. */
const RATES = [8000, 96000];
/** The rate the samples of a file without one, and of the built-in samples, are counted at. */
export const USUAL_RATE = 48000;
/** How many written out loops are kept for the next note or module that wants the same. */
const KEPT_LOOPS = 48;

/** A buffer with the given channels. */
export function bufferOf(channels: readonly Float32Array[], rate: number): AudioBuffer {
  const b = new AudioBuffer({ length: channels[0].length, numberOfChannels: channels.length, sampleRate: rate });
  channels.forEach((c, i) => b.copyToChannel(c, i));
  return b;
}
const channelsOf = (b: AudioBuffer) => Array.from({ length: b.numberOfChannels }, (_, i) => b.getChannelData(i));

/** Keeps the sounds, each made once. */
class ZoneSounds {
  /** By sample id. The bytes tell whether it still is the same sample: one can be deleted, and brought back. */
  private readonly plain = new Map<string, { bytes?: ArrayBuffer; sound: Promise<Plain | null> }>();
  private readonly looped = new Map<string, { of: AudioBuffer; sound: ZoneSound }>();

  private async read(ctx: BaseAudioContext, id: string, bytes?: ArrayBuffer): Promise<Plain | null> {
    const wav = bytes && readWav(bytes);
    if (wav && wav.channels.length <= 2 && wav.rate >= RATES[0] && wav.rate <= RATES[1]) return { buffer: bufferOf(wav.channels, wav.rate), scale: 1 };
    const buffer = await getBuffer(ctx, id);
    return buffer && { buffer, scale: buffer.sampleRate / ((bytes && soundFileFacts(bytes)?.rate) || USUAL_RATE) };
  }

  /** A sample as it is, or null if it is not in this browser or cannot be read. */
  async sample(ctx: BaseAudioContext, id: string): Promise<Plain | null> {
    const bytes = (await loadedSample(id))?.bytes;
    if (!bytes && !isBuiltin(id)) { this.plain.delete(id); return null; }
    let p = this.plain.get(id);
    if (!p || p.bytes !== bytes) this.plain.set(id, (p = { bytes, sound: this.read(ctx, id, bytes) }));
    return p.sound;
  }

  /** A sample with its loop, which is counted in samples of its file. */
  async zone(ctx: BaseAudioContext, id: string, loop?: Loop): Promise<ZoneSound | null> {
    const p = await this.sample(ctx, id);
    if (!p) return null;
    const { buffer, scale } = p, rate = buffer.sampleRate, secs = buffer.duration;
    const source = fitLoop(loop && { ...loop, from: Math.round(loop.from * scale), to: Math.round(loop.to * scale) }, buffer.length);
    if (!source) return { buffer, secs };
    const key = `${id} ${source.from} ${source.to} ${source.kind}`, had = this.looped.get(key);
    if (had?.of === buffer) return had.sound;
    const out = writeOut(channelsOf(buffer), rate, source);
    if (!out) return { buffer, secs, source, loop: { from: source.from / rate, to: source.to / rate } };
    const sound: ZoneSound = { buffer: bufferOf(out.channels, rate), secs, source, loop: { from: out.from / rate, to: out.to / rate } };
    this.looped.set(key, { of: buffer, sound });
    if (this.looped.size > KEPT_LOOPS) this.looped.delete(this.looped.keys().next().value!);
    return sound;
  }
}
/** The one store of them. */
export const zoneSounds = new ZoneSounds();
