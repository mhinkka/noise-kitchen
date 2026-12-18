// Records a stereo signal to MP3, encoding as it plays so a long recording needs little memory.
import { Mp3Encoder } from '@breezystack/lamejs';

/** MP3 bit rate in kbit/s: transparent for most material, about 1.4 MB a minute. */
const KBPS = 192;
/** Frames per processing block: about 90 ms at 44.1 kHz. */
const BLOCK = 4096;
/** Sample rates MP3 can store. */
const MP3_RATES = [8000, 11025, 12000, 16000, 22050, 24000, 32000, 44100, 48000];

/** Converts −1…1 floats to 16-bit samples, clipping anything louder. */
function toInt16(src: Float32Array, dst: Int16Array) {
  for (let i = 0; i < src.length; i++) {
    const v = Math.max(-1, Math.min(1, src[i]));
    dst[i] = v < 0 ? v * 0x8000 : v * 0x7fff;
  }
}

/** One recording: started on construction, finished by stop(). */
export class Mp3Recorder {
  private readonly node: ScriptProcessorNode;
  private readonly encoder: Mp3Encoder;
  private readonly parts: Uint8Array[] = [];
  private frames = 0;

  /** Whether MP3 can store audio at this sample rate. */
  static supports(sampleRate: number) { return MP3_RATES.includes(sampleRate); }

  /** Starts recording source, a stereo node, into an MP3. sink keeps the recorder running without being heard. */
  constructor(private readonly ctx: BaseAudioContext, private readonly source: AudioNode, sink: AudioNode) {
    this.encoder = new Mp3Encoder(2, ctx.sampleRate, KBPS);
    this.node = ctx.createScriptProcessor(BLOCK, 2, 2);
    this.node.channelCountMode = 'explicit';
    const l = new Int16Array(BLOCK), r = new Int16Array(BLOCK);
    this.node.onaudioprocess = e => {
      const inL = e.inputBuffer.getChannelData(0), inR = e.inputBuffer.getChannelData(1);
      toInt16(inL, l); toInt16(inR, r);
      const out = this.encoder.encodeBuffer(l, r);
      if (out.length) this.parts.push(out);
      this.frames += inL.length;
    };
    source.connect(this.node);
    this.node.connect(sink);
  }

  /** Length recorded so far, in seconds. */
  seconds() { return this.frames / this.ctx.sampleRate; }

  /** Ends the recording and returns it as an MP3 file. */
  stop(): Blob {
    this.node.onaudioprocess = null;
    this.source.disconnect(this.node);
    this.node.disconnect();
    const tail = this.encoder.flush();
    if (tail.length) this.parts.push(tail);
    return new Blob(this.parts as BlobPart[], { type: 'audio/mpeg' });
  }
}
