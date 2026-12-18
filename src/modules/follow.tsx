// FOLLOW: envelope follower. Turns a sound's loudness into a control voltage, its inverse and a gate.
import { AudioHost } from '../audio/AudioModule';
import { DspModule } from '../audio/DspModule';
import { FollowDsp } from '../audio/followDsp';
import { param, port, sec } from '../core/params';
import type { ModuleSpec } from '../core/types';
import { useAudio } from '../ui/context';
import { Grow, Ins, J, K, Knobs, LabeledLed, Outs, PortRow } from '../ui/controls';
import { moduleColor } from '../core/moduleGroups';

const SETTINGS = ['gain', 'att', 'rel', 'thresh'];
const OUTPUTS = ['env', 'inv', 'gate'];

/** Envelope follower audio. Public so the panel's lights can read the envelope and gate. */
export class FollowAudio extends DspModule {
  private readonly meters: AnalyserNode[] = [];
  private readonly probe = new Float32Array(1);

  /** Builds the jacks around the processor. */
  constructor(host: AudioHost, id: string, params: Record<string, number>) {
    super(host, id, params, FollowDsp, 'envelope-follower', 1, SETTINGS, OUTPUTS.length);
    this.input('in').connect(this.dspIn, 0, 0);
    OUTPUTS.forEach((p, i) => {
      const o = this.output(p, this.gain(1));
      this.dspOut.connect(o, i);
      if (p !== 'inv') this.meters.push(this.analyser(o, 32));
    });
  }

  /** The envelope (0) or gate (1) now, 0–1. */
  level(i: 0 | 1) {
    this.meters[i].getFloatTimeDomainData(this.probe);
    return (this.probe[0] || 0) / 10;
  }
}

function FollowPanel() {
  const audio = useAudio<FollowAudio>();
  return <>
    <Knobs><K p="gain" /><K p="thresh" /><K p="att" size="sm" /><K p="rel" size="sm" /></Knobs>
    <div className="ledrow">
      <LabeledLed label="Env" get={() => audio()?.level(0) ?? 0} row />
      <LabeledLed label="Gate" get={() => audio()?.level(1) ?? 0} row />
    </div>
    <Grow />
    <PortRow><Ins cols={1}><J p="in" /></Ins><Outs cols={1}><J p="env" out /></Outs></PortRow>
    <Outs><J p="inv" out /><J p="gate" out /></Outs>
  </>;
}

const follow: ModuleSpec = {
  def: {
    type: 'follow', name: 'FOLLOW', full: 'Envelope follower', hp: 8, color: moduleColor('follow'),
    params: [
      param('gain', 'Gain', 0.1, 10, 1, { exp: true, fmt: v => '×' + (v < 1 ? v.toFixed(2) : v.toFixed(1)) }),
      param('thresh', 'Threshold', 0.5, 10, 3, { fmt: v => v.toFixed(1) + ' V' }),
      param('att', 'Attack', 0.0005, 0.5, 0.005, { exp: true, fmt: sec }),
      param('rel', 'Release', 0.01, 3, 0.2, { exp: true, fmt: sec }),
    ],
    inputs: [port('in', 'In')],
    outputs: [port('env', 'Env', 'cv'), port('inv', 'Inv', 'cv'), port('gate', 'Gate', 'gate')],
  },
  doc: {
    purpose: 'Turns how loud a sound is into a voltage and a gate.',
    about: 'An envelope follower: it listens to a sound and outputs how loud it is, as a voltage. Loud moments give a high voltage and silence gives 0 V, so any sound can move a knob for you. Inv goes the other way, high in silence and low when loud, which is what you need to make one sound duck another, such as a pad that dips on every kick drum. Gate opens whenever the sound is louder than Threshold, so a drum loop or a sample can trigger envelopes and sequencers.',
    params: {
      gain: 'How much the loudness is amplified before it becomes a voltage. At 1×, a full 5 V sound gives 10 V; raise it for quiet sounds.',
      thresh: 'The envelope voltage at which Gate opens. It closes again when the envelope falls below 70% of this, so it does not flicker.',
      att: 'Attack: how fast the envelope follows a sound getting louder. Short catches every drum hit.',
      rel: 'Release: how fast it falls back when the sound gets quieter. Longer is smoother; for ducking, this is how slowly the other sound comes back.',
    },
    inputs: {
      in: 'The sound to listen to: any audio, such as a drum, a sample or a whole mix.',
    },
    outputs: {
      env: 'The loudness, 0–10 V. The Env light shows it.',
      inv: '10 V minus the envelope: 10 V in silence, lower as the sound gets louder. Patch it into a VCA CV to duck another sound.',
      gate: '10 V while the envelope is above Threshold. The Gate light shows it.',
    },
    usage: [
      'Ducking: patch a kick drum into In and Inv into the CV of the VCA a pad goes through. The pad dips on every kick.',
      'Auto-wah: patch a sound into In and Env into a filter cutoff. Louder playing opens the filter.',
      'Trigger from audio: patch a drum loop into In and Gate into an ADSR Gate, then adjust Threshold until it opens only on the hits you want.',
    ],
    tips: [
      'Watch the Env light while you set Gain: it should get bright on the loudest moments.',
      'A long Release turns a busy rhythm into a slow swell.',
    ],
  },
  audio: FollowAudio,
  Panel: FollowPanel,
};

export default follow;
