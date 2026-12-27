// Reads how loud a signal is in bands of pitch, for the pictures behind the lyrics.
import { soundBands } from '../core/analysis/soundBands';

/** Samples in one reading: enough to tell bass notes from a kick. */
const SIZE = 4096;

/** Listens to a node without changing its sound. It is made when a picture first asks. */
export class BandTap {
  private readonly node: AnalyserNode;
  private readonly bins = new Uint8Array(SIZE / 2);

  /** sink: a silent destination, which keeps the analyser running. */
  constructor(private readonly source: AudioNode, sink: AudioNode) {
    this.node = new AnalyserNode(source.context, { fftSize: SIZE, smoothingTimeConstant: 0.6, minDecibels: -80, maxDecibels: -18 });
    source.connect(this.node);
    this.node.connect(sink);
  }

  /** Writes how loud each band is now, 0–1, from the lowest up. */
  read(out: Float32Array) {
    this.node.getByteFrequencyData(this.bins);
    soundBands(this.bins, this.node.context.sampleRate, out);
  }

  /** Stops listening. */
  destroy() {
    this.source.disconnect(this.node);
    this.node.disconnect();
  }
}
