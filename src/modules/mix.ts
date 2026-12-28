// MIX: four-channel mixer. Of polyphonic cables it makes one signal, or while Poly is on one mix for each voice (see decision 192).
import { type AudioHost, AudioModule } from '../audio/AudioModule';
import { param, port, toggle } from '../core/params';
import type { ModuleSpec } from '../core/types';
import { moduleColor } from '../core/moduleGroups';

/** The channels of the mixer. */
export const CHANNELS = [1, 2, 3, 4];

class MixAudio extends AudioModule {
  private readonly channels: GainNode[];
  private readonly master: GainNode;

  constructor(host: AudioHost, id: string, params: Record<string, number>) {
    super(host, id, params);
    this.master = this.output('out', this.gain(0.8));
    this.channels = CHANNELS.map(i => {
      const g = this.gain(0.8);
      this.input('i' + i).connect(g).connect(this.master);
      return g;
    });
  }

  protected onParam(k: string, v: number) {
    if (k === 'poly') return; // how many voices it runs, which core/poly.ts tells the engine
    const g = k === 'master' ? this.master : this.channels[+k.slice(1) - 1];
    this.smooth(g.gain, v);
  }
}

const mix: ModuleSpec = {
  def: {
    type: 'mix', name: 'MIX', full: 'Mixer', hp: 10, color: moduleColor('mix'), poly: true, polyWhen: 'poly', rests: true,
    params: [...CHANNELS.map(i => param('l' + i, 'Ch ' + i, 0, 1, 0.8)), param('master', 'Master', 0, 1, 0.8), toggle('poly', 'Poly', 0, { noauto: true, norand: true })],
    inputs: CHANNELS.map(i => port('i' + i, 'In ' + i)),
    outputs: [port('out', 'Out')],
  },
  doc: {
    purpose: 'Adds up to four signals into one, each with its own level.',
    about: 'A four-channel mixer. It adds up to four signals into one, each with its own level, so several oscillators or sound sources can share one filter and amplifier. Thick cables, which carry several notes, are added up too; switch it to Poly to keep the notes apart.',
    params: {
      ...Object.fromEntries(CHANNELS.map(i => ['l' + i, `Level of input ${i}.`])),
      master: 'Level of the summed output.',
      poly: 'Mono: the notes of a thick cable are added up into one signal, so that what comes after works on all of them together, as a distortion does on a chord. Poly: each note is mixed by itself and Out is a thick cable, so that every note can have a filter and an envelope of its own after it.',
    },
    inputs: Object.fromEntries(CHANNELS.map(i => ['i' + i, `Signal input ${i}.`])),
    outputs: { out: 'The sum of all four channels, scaled by Master. In Poly, with a thick cable patched in, one sum for each note.' },
    usage: [
      'Patch two or more sources into the inputs, set their balance with the channel knobs, and patch Out into a VCF or VCA.',
      'The Drawbar organ preset uses it to blend sines an octave and a twelfth apart.',
    ],
    tips: [
      'For chords through several oscillators: KEYS P V/O into each VCO, the VCOs into MIX in Poly, then a VCF and a VCA. Before FOLD or another distortion, Mono makes a chord growl as an amplifier does.',
      'Lower Master if the result distorts: the audio output’s limiter will squash loud mixes.',
    ],
  },
  audio: MixAudio,
};

export default mix;
