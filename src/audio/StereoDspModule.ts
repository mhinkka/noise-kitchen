// Base for stereo effects computed in a processor (CHORUS, PITCH): their jacks, and L for both sides while R is empty.
import type { AudioHost } from './AudioModule';
import { DspModule, type DspClass } from './DspModule';

/**
 * An effect with inputs l and r, voltages after them, and outputs outl and outr. Its processor gets L, R and the voltages as channels, in that
 * order, and is told by the setting inROn whether R is patched: while it is not, it takes L for both sides.
 */
export abstract class StereoDspModule extends DspModule {
  /** name identifies the processor; settings lists the knobs it receives; cvs are the inputs that carry voltages. */
  constructor(host: AudioHost, id: string, params: Record<string, number>, dsp: DspClass, name: string, settings: readonly string[], cvs: readonly string[]) {
    super(host, id, params, dsp, name, 2 + cvs.length, settings);
    ['l', 'r', ...cvs].forEach((p, i) => this.input(p).connect(this.dspIn, 0, i));
    ['outl', 'outr'].forEach((p, i) => this.dspOut.connect(this.output(p, this.gain(1)), i));
  }

  protected onPatched(port: string, on: boolean) {
    if (port === 'r') this.setDsp({ inROn: on ? 1 : 0 });
  }

  protected onDspReady() { this.setDsp({ inROn: this.isPatched('r') ? 1 : 0 }); }
}
