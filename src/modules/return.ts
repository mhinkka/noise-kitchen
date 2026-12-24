// RETURN: the sound other tracks send to this one, as two audio outputs. It makes its track an effect track (core/sends.ts): one reverb
// or echo after it serves every track that sends to it.
import { type AudioHost, AudioModule } from '../audio/AudioModule';
import { moduleColor } from '../core/moduleGroups';
import { param, port } from '../core/params';
import type { ModuleSpec } from '../core/types';

/** Volts at full scale: the same 5 V the AUDIO module plays at full volume. */
export const FULL = 5;

/** Brings what is sent to the track into the rack, split into left and right. Public so the panel can show its level. */
export class ReturnAudio extends AudioModule {
  private readonly outL: GainNode;
  private readonly outR: GainNode;
  private readonly splitter: ChannelSplitterNode;
  private readonly from?: AudioNode;
  private readonly meter: AnalyserNode;
  private readonly probe = new Float32Array(256);

  /** Creates the jacks and listens to the track's sends; outside a track it stays silent. */
  constructor(host: AudioHost, id: string, params: Record<string, number>) {
    super(host, id, params);
    this.outL = this.output('l', this.gain(0));
    this.outR = this.output('r', this.gain(0));
    this.splitter = this.own(new ChannelSplitterNode(this.ctx, { numberOfOutputs: 2 }));
    this.splitter.connect(this.outL, 0);
    this.splitter.connect(this.outR, 1);
    this.from = host.sendReturn?.();
    this.from?.connect(this.splitter);
    const sum = this.gain(0.5);
    this.outL.connect(sum);
    this.outR.connect(sum);
    this.meter = this.analyser(sum, 256);
    this.setGain();
  }

  /** Whether the module is in a track, where sends can reach it. */
  inTrack() { return !!this.from; }

  /** The peak level now, in volts. */
  level() {
    this.meter.getFloatTimeDomainData(this.probe);
    let m = 0;
    for (const v of this.probe) m = Math.max(m, Math.abs(v));
    return m;
  }

  protected onParam(k: string) { if (k === 'gain') this.setGain(); }

  destroy() {
    // Only this module's tap: the strip goes on gathering for the next one
    try { this.from?.disconnect(this.splitter); } catch { /* already gone */ }
    super.destroy();
  }

  private setGain() {
    const g = this.params.gain * FULL;
    this.smooth(this.outL.gain, g);
    this.smooth(this.outR.gain, g);
  }
}

const ret: ModuleSpec = {
  def: {
    type: 'return', name: 'RETURN', full: 'Return from other tracks', hp: 6, color: moduleColor('return'),
    params: [param('gain', 'Gain', 0, 2, 1, { fmt: v => '×' + v.toFixed(2) })],
    inputs: [],
    outputs: [port('l', 'L', 'audio'), port('r', 'R', 'audio')],
  },
  doc: {
    purpose: 'Brings in the sound other tracks send, for one effect shared by many.',
    about: 'Makes its track an **effect track**. Every other track then has a slider named after this track, beside its volume and pan, that sends some of its sound here. Patch L and R into a reverb or an echo and on to AUDIO: one effect serves the whole song, which takes far less of the processor than one on every track, and puts the instruments in the same room.\n\nThe sound is sent after each track’s volume and pan, so a quieter or muted track sends less or nothing.\n\nIn a **group** of tracks it brings in all of the sound of the tracks in it, with no sliders to turn: whatever stands between RETURN and AUDIO works on the whole group. A full-scale send gives ±5 V, the same level as the other audio modules.',
    params: { gain: 'How loud what comes in is, ×0 to ×2.' },
    inputs: {},
    outputs: { l: 'The left side of everything sent to this track.', r: 'The right side.' },
    usage: [
      'Add the instrument **Shared hall**, **Shared room** or **Shared echo** as a new track, for an effect track that is ready to use.',
      'Turn the effect’s own dry level down: the tracks themselves are already heard, and the effect track adds only the echo or the room.',
      'Effect tracks stay heard when you solo another track, so a soloed track keeps its reverb.',
    ],
    tips: ['An effect track cannot send to another: sound would go round in a circle.'],
  },
  audio: ReturnAudio,
};

export default ret;
