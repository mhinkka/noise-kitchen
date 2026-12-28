// Records a stereo signal to MP3 or WAV, encoding as it plays so only the finished file's bytes are kept.
import type { Sound } from '../core/sound';
import { wavHeader } from '../core/wavFile';
import { Mp3Encoder } from '@breezystack/lamejs';
import type { RecSettings } from './recordSettings';
import { Resampler } from './resampler';

/** Frames per processing block: about 90 ms at 44.1 kHz. */
const BLOCK = 4096;
/** Sample rates MP3 can store. */
const MP3_RATES = [8000, 11025, 12000, 16000, 22050, 24000, 32000, 44100, 48000];
/** Level that counts as sound when waiting for it: about −80 dB. */
const SOUND = 1e-4;

const clip = (v: number) => (v > 1 ? 1 : v < -1 ? -1 : v);
const int16 = (v: number) => { v = clip(v); return v < 0 ? v * 0x8000 : v * 0x7fff; };

/** Turns blocks of channel data into file bytes. */
interface Encoder {
  /** Encodes one block: one array per channel, all the same length. */
  write(ch: Float32Array[]): Uint8Array | null;
  /** The bytes still held back, at the end of the recording. */
  flush(): Uint8Array | null;
  /** The finished file from all the encoded parts. */
  finish(parts: readonly BlobPart[], frames: number): Blob;
}

/**
 * MP3 through LAME, at a constant bit rate. Audio at a rate MP3 cannot store (the app may run at rates
 * between 44.1 and 48 kHz) is converted to the nearest rate above it that MP3 can, or 48 kHz.
 */
function mp3Encoder(channels: number, rate: number, kbps: number): Encoder {
  if (MP3_RATES.includes(rate)) return lameEncoder(channels, rate, kbps);
  const to = MP3_RATES.find(r => r > rate) ?? 48000;
  return resampled(lameEncoder(channels, to, kbps), new Resampler(rate, to, channels));
}

/** enc, fed through resampler first. */
function resampled(enc: Encoder, resampler: Resampler): Encoder {
  const join = (a: Uint8Array | null, b: Uint8Array | null) => {
    if (!a || !b) return a ?? b;
    const out = new Uint8Array(a.length + b.length);
    out.set(a); out.set(b, a.length);
    return out;
  };
  return {
    write: ch => enc.write(resampler.process(ch))?.slice() ?? null,
    flush: () => join(enc.write(resampler.flush())?.slice() ?? null, enc.flush()),
    finish: enc.finish,
  };
}

/** MP3 through LAME at a rate it can store. */
function lameEncoder(channels: number, rate: number, kbps: number): Encoder {
  const enc = new Mp3Encoder(channels, rate, kbps);
  let ints: Int16Array[] = [];
  return {
    write(ch) {
      if (ints[0]?.length !== ch[0].length) ints = ch.map(c => new Int16Array(c.length));
      ch.forEach((c, i) => { const d = ints[i]; for (let j = 0; j < c.length; j++) d[j] = int16(c[j]); });
      const out = channels === 2 ? enc.encodeBuffer(ints[0], ints[1]) : enc.encodeBuffer(ints[0]);
      return out.length ? out : null;
    },
    flush() { const t = enc.flush(); return t.length ? t : null; },
    finish: parts => new Blob([...parts], { type: 'audio/mpeg' }),
  };
}

/** WAV: uncompressed PCM, 16 or 24-bit integer or 32-bit float, channels interleaved. */
function wavEncoder(channels: number, rate: number, kind: 'wav16' | 'wav24' | 'wav32f'): Encoder {
  const bytes = kind === 'wav16' ? 2 : kind === 'wav24' ? 3 : 4;
  return {
    write(ch) {
      const n = ch[0].length, buf = new Uint8Array(n * channels * bytes), dv = new DataView(buf.buffer);
      let o = 0;
      for (let j = 0; j < n; j++) {
        for (let c = 0; c < channels; c++) {
          const v = ch[c][j];
          if (kind === 'wav32f') dv.setFloat32(o, v, true);
          else if (kind === 'wav16') dv.setInt16(o, int16(v), true);
          else {
            const x = Math.round(clip(v) * (v < 0 ? 0x800000 : 0x7fffff));
            buf[o] = x & 0xff; buf[o + 1] = (x >> 8) & 0xff; buf[o + 2] = (x >> 16) & 0xff;
          }
          o += bytes;
        }
      }
      return buf;
    },
    flush: () => null,
    finish(parts, frames) {
      const header = wavHeader({ channels, rate, bits: bytes * 8, float: kind === 'wav32f' }, frames * channels * bytes);
      return new Blob([header, ...parts] as BlobPart[], { type: 'audio/wav' });
    },
  };
}

/** Bytes made of a sound are handed to the browser as a Blob, which it need not keep in the page's memory, each time there are so many. */
const PIECE = 4 << 20;

/** Encodes a buffer as a file with the given settings. */
export const encodeBuffer = (buf: AudioBuffer, s: RecSettings): Blob =>
  encodeSound({ rate: buf.sampleRate, channels: Array.from({ length: buf.numberOfChannels }, (_, c) => buf.getChannelData(c)) }, s);

/** Encodes a finished sound, such as an offline render, as a file with the given settings. */
export function encodeSound({ channels: given, rate }: Sound, s: RecSettings): Blob {
  const channels = s.mono ? 1 : 2;
  const enc = s.format === 'mp3' ? mp3Encoder(channels, rate, s.kbps) : wavEncoder(channels, rate, s.format);
  const [l, r = l] = given, pieces: Blob[] = [];
  let parts: Uint8Array[] = [], held = 0;
  const add = (out: Uint8Array) => {
    parts.push(out);
    if ((held += out.length) >= PIECE) { pieces.push(new Blob(parts as BlobPart[])); parts = []; held = 0; }
  };
  const mix = new Float32Array(BLOCK);
  for (let i = 0; i < l.length; i += BLOCK) {
    const a = l.subarray(i, i + BLOCK), b = r.subarray(i, i + BLOCK);
    let ch = [a, b];
    if (channels === 1) {
      const m = mix.subarray(0, a.length);
      for (let j = 0; j < a.length; j++) m[j] = (a[j] + b[j]) / 2;
      ch = [m];
    }
    const out = enc.write(ch);
    if (out) add(out.slice()); // the encoder may reuse its output buffer
  }
  const tail = enc.flush();
  if (tail) add(tail);
  return enc.finish([...pieces, ...parts as BlobPart[]], l.length);
}

/** One recording: started on construction, finished by stop(). */
export class Recorder {
  private readonly node: ScriptProcessorNode;
  private readonly enc: Encoder;
  private readonly parts: Uint8Array[] = [];
  private frames = 0;
  private waiting: boolean;

  /** Starts recording source, a stereo node. sink keeps the recorder running without being heard. */
  constructor(private readonly ctx: BaseAudioContext, private readonly source: AudioNode, sink: AudioNode, s: RecSettings) {
    const channels = s.mono ? 1 : 2;
    this.enc = s.format === 'mp3' ? mp3Encoder(channels, ctx.sampleRate, s.kbps) : wavEncoder(channels, ctx.sampleRate, s.format);
    this.waiting = s.waitForSound;
    this.node = ctx.createScriptProcessor(BLOCK, 2, 2);
    this.node.channelCountMode = 'explicit';
    const mix = new Float32Array(BLOCK);
    this.node.onaudioprocess = e => {
      let l = e.inputBuffer.getChannelData(0), r = e.inputBuffer.getChannelData(1);
      if (this.waiting) {
        // Skip to the first sample loud enough to count as sound
        let i = 0;
        while (i < l.length && Math.abs(l[i]) < SOUND && Math.abs(r[i]) < SOUND) i++;
        if (i === l.length) return;
        this.waiting = false;
        l = l.subarray(i); r = r.subarray(i);
      }
      let ch = [l, r];
      if (channels === 1) {
        const m = mix.subarray(0, l.length);
        for (let i = 0; i < l.length; i++) m[i] = (l[i] + r[i]) / 2;
        ch = [m];
      }
      const out = this.enc.write(ch);
      if (out) this.parts.push(out);
      this.frames += l.length;
    };
    source.connect(this.node);
    this.node.connect(sink);
  }

  /** Length recorded so far, in seconds. */
  seconds() { return this.frames / this.ctx.sampleRate; }

  /** Whether it is still waiting for the first sound. */
  isWaiting() { return this.waiting; }

  /** Ends the recording and returns the file, or null if nothing was recorded. */
  stop(): Blob | null {
    this.node.onaudioprocess = null;
    this.source.disconnect(this.node);
    this.node.disconnect();
    const tail = this.enc.flush();
    if (tail) this.parts.push(tail);
    return this.frames ? this.enc.finish(this.parts as BlobPart[], this.frames) : null;
  }
}
