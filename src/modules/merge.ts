// MERGE: joins single signals into one polyphonic cable, the other way round from SPLIT.
import { type AudioHost, AudioModule } from '../audio/AudioModule';
import { moduleColor } from '../core/moduleGroups';
import { param, polyPort, port } from '../core/params';
import type { ModuleSpec } from '../core/types';
import { EACH_VOICE, MANY_VOICES, POLY_VOICES } from '../core/voiceCount';

/** Merge audio: each input becomes a channel of the thick outputs. How many of them the cable takes along is up to core/poly.ts. */
class MergeAudio extends AudioModule {
  constructor(host: AudioHost, id: string, params: Record<string, number>) {
    super(host, id, params);
    this.polyOutput('out', EACH_VOICE.map(v => this.input('v' + v)));
    const gates = EACH_VOICE.map(() => this.constant(0));
    this.polyGateOutput('gate', gates);
    for (const v of EACH_VOICE) this.countInput('g' + v, (on, t) => {
      const carried = v <= this.width; // the cable has no channel for the others, whose gates would play a voice of those it has
      if (on && this.unheard) { if (carried) this.host.emitSkipped(this.id, 'gate', t, v - 1); return; }
      gates[v - 1].offset.setValueAtTime(on ? 10 : 0, t);
      if (carried) this.sendPolyGate('gate', v - 1, on, t);
    });
  }

  /** How many voices the cables carry. */
  private get width() { return Math.round(this.params.n); }

  /** What is planned at the input of a voice. */
  plannedVolts(p: string, voice: number, t: number) { return p === 'out' ? this.host.sourceVolts(this.id, `v${voice + 1}`, 0, t) : undefined; }
}

const merge: ModuleSpec = {
  def: {
    type: 'merge', name: 'MERGE', full: 'Voices together', hp: 13, color: moduleColor('merge'),
    params: [param('n', 'Voices', 2, MANY_VOICES, POLY_VOICES, { step: 1, norand: true, noauto: true, fmt: v => String(Math.round(v)) })],
    inputs: [...EACH_VOICE.map(v => port('v' + v, `V${v}`, 'cv')), ...EACH_VOICE.map(v => port('g' + v, `G${v}`, 'gate'))],
    outputs: [polyPort('out', 'Out', 'cv', MANY_VOICES), polyPort('gate', 'Gate', 'gate', MANY_VOICES)],
    polyWidth: params => Math.round(params.n ?? POLY_VOICES),
  },
  doc: {
    purpose: 'Joins single voices into one thick cable that plays them all.',
    about: 'Puts up to eight signals side by side on one thick (polyphonic) cable. A module that plays voices, such as VCO, VCF, ADSR and VCA, then runs once for each of them, so one oscillator plays a chord made of four sequencers. The voices stay apart, unlike in MIX, which adds signals into one. The upper half is for pitches, other voltages and sound, the lower half for gates, which stay exactly in time. SPLIT does the opposite.',
    params: { n: 'How many voices the thick cables carry: the first so many of the jacks. Each voice costs some of the processor, so choose no more than you use.' },
    inputs: Object.fromEntries(EACH_VOICE.flatMap(v => [
      ['v' + v, `The pitch, voltage or sound of voice ${v}.`],
      ['g' + v, `The gate of voice ${v}.`],
    ])),
    outputs: {
      out: 'The voices V1, V2 and so on, on one thick cable. Patch it into VCO V/Oct to play them all.',
      gate: 'The gates G1, G2 and so on, on one thick cable. Patch it into ADSR Gate.',
    },
    usage: [
      'A chord of sequencers: patch the pitches of several sequencers into V1, V2 and V3, their gates into G1, G2 and G3, and set Voices to 3. One VCO, ADSR and VCA then play them all.',
      'Put it after SPLIT to join the voices again once you have changed some of them.',
    ],
    tips: ['A module without voices, such as DELAY or AUDIO, plays the sum of a thick cable.', 'Patch the same pitch into two jacks, one through ATTEN with a little Offset, for a fat detuned unison.'],
  },
  audio: MergeAudio,
};

export default merge;
