// Reads how loud a signal is on its way through the engine, for the level meters of the tracks and the toolbar.

/** Samples in one reading: a little more than the time between two screen frames, so that no peak is missed. */
const SIZE = 1024;

/** Listens to a node without changing its sound. It is made when a meter first asks, so a render without meters has none. */
export class LevelTap {
  private readonly split: ChannelSplitterNode;
  private readonly channels: readonly AnalyserNode[];
  private readonly buf = new Float32Array(SIZE);

  /** sink: a silent destination, which keeps the analysers running. */
  constructor(private readonly source: AudioNode, sink: AudioNode) {
    const { context: ctx } = source;
    this.split = new ChannelSplitterNode(ctx, { numberOfOutputs: 2 });
    this.channels = [0, 1].map(i => {
      const an = new AnalyserNode(ctx, { fftSize: SIZE });
      this.split.connect(an, i);
      an.connect(sink);
      return an;
    });
    source.connect(this.split);
  }

  /** The peak of the left and the right channel over the last moment; 1 is full scale. */
  read(): readonly [number, number] {
    const peak = (an: AnalyserNode) => {
      an.getFloatTimeDomainData(this.buf);
      let max = 0;
      for (const v of this.buf) max = Math.max(max, Math.abs(v));
      return max;
    };
    return [peak(this.channels[0]), peak(this.channels[1])];
  }

  /** Stops listening. */
  destroy() {
    this.source.disconnect(this.split);
    this.split.disconnect();
    for (const an of this.channels) an.disconnect();
  }
}
