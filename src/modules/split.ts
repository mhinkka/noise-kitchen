// SPLIT: takes a polyphonic cable apart, so that each voice of a chord can be patched on its own.
import { type AudioHost, AudioModule } from '../audio/AudioModule';
import { moduleColor } from '../core/moduleGroups';
import { polyPort, port } from '../core/params';
import type { ModuleSpec } from '../core/types';
import { EACH_VOICE, MANY_VOICES } from '../core/voiceCount';

/** The input behind the thick Gate jack for one voice: it is no jack of its own. */
const gateOf = (voice: number) => `gate${voice}`;

/** Split audio: a jack for each channel of a cable, and the same for gates, whose edges go on as they come. */
class SplitAudio extends AudioModule {
  constructor(host: AudioHost, id: string, params: Record<string, number>) {
    super(host, id, params);
    const volts = this.wideInput('in', MANY_VOICES), gates = this.wideInput('gate', MANY_VOICES);
    for (const v of EACH_VOICE) {
      volts.connect(this.output('v' + v, this.gain(1)), v - 1);
      this.gateOutput('g' + v);
      this.countInput(gateOf(v), (on, t) => this.sendGate('g' + v, on, t));
      gates.connect(this.inputNode(gateOf(v))!, v - 1);
    }
  }

  isGateInput(p: string) { return p === 'gate' || super.isGateInput(p); }

  /** An edge goes to the voice of its channel, or to every one when it comes from a mono cable. */
  receiveGate(p: string, on: boolean, t: number, source?: string, voice?: number) {
    if (p !== 'gate') { super.receiveGate(p, on, t, source, voice); return; }
    for (const v of voice === undefined ? EACH_VOICE : [voice + 1]) super.receiveGate(gateOf(v), on, t, source, voice);
  }

  receiveSkipped(p: string, t: number, voice?: number) { for (const v of p !== 'gate' ? [] : voice === undefined ? EACH_VOICE : [voice + 1]) super.receiveSkipped(gateOf(v), t); }

  protected onPatched(p: string, on: boolean) { if (p === 'gate') for (const v of EACH_VOICE) this.setPatched(gateOf(v), on); }

  /** What is planned for the voice at In. */
  plannedVolts(p: string, _voice: number, t: number) {
    return p[0] === 'v' ? this.host.sourceVolts(this.id, 'in', Number(p.slice(1)) - 1, t) : undefined;
  }
}

const split: ModuleSpec = {
  def: {
    type: 'split', name: 'SPLIT', full: 'Voices apart', hp: 13, color: moduleColor('split'),
    params: [],
    inputs: [polyPort('in', 'In', 'cv', MANY_VOICES), polyPort('gate', 'Gate', 'gate', MANY_VOICES)],
    outputs: [...EACH_VOICE.map(v => port('v' + v, `V${v}`, 'cv')), ...EACH_VOICE.map(v => port('g' + v, `G${v}`, 'gate'))],
  },
  doc: {
    purpose: 'Takes a thick cable of a chord apart into its single voices.',
    about: 'A thick (polyphonic) cable carries up to eight voices at once, such as the notes of a chord. Most of the time that is all you need, as a VCO or an ADSR plays every voice of it alike. SPLIT gives each voice a jack of its own, so that you can treat them differently: one note to a bass, another to a bell, or each gate a little later than the last. The upper half is for pitches, other voltages and sound, the lower half for gates, which stay exactly in time. MERGE joins voices again.',
    params: {},
    inputs: {
      in: 'The thick cable to take apart: P V/Oct or P Vel of KEYS, or sound such as VCO Saw while it plays several voices. A thin cable comes out of every V jack.',
      gate: 'The gates of the voices: P Gate of KEYS or TRACK IN. A thin cable comes out of every G jack.',
    },
    outputs: Object.fromEntries(EACH_VOICE.flatMap(v => [
      ['v' + v, `Voice ${v} of In${v > 4 ? ', silent while the cable carries fewer' : ''}.`],
      ['g' + v, `The gate of voice ${v}${v > 4 ? ', silent while the cable carries fewer' : ''}.`],
    ])),
    usage: [
      'Strum a chord: patch KEYS P Gate into Gate, G2, G3 and G4 through a GATE each with a little more Delay, and all four into MERGE. MERGE Gate then opens the envelopes.',
      'Two sounds from one keyboard: patch KEYS P V/Oct into In, and V1 and V2 into two different VCOs.',
      'Put the voices of a chord at different places from left to right: patch a VCA Out into In, and V1 to V4 into MIX-8 with a different pan each.',
    ],
    tips: [
      'KEYS gives its first voice to the first key you hold, the second to the next, and so on, so V1 is not always the lowest note.',
      'KEYS sends four voices, or eight with its Voices button on.',
    ],
  },
  audio: SplitAudio,
};

export default split;
