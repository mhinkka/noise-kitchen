// VOCODER: a synth that talks. The changing tone of a voice, or of drums, shapes another sound band by band.
import type { AudioHost } from '../audio/AudioModule';
import { DspModule } from '../audio/DspModule';
import { VocoderDsp } from '../audio/vocoderDsp';
import { moduleColor } from '../core/moduleGroups';
import { param, port, sec, toggle } from '../core/params';
import type { ModuleSpec } from '../core/types';

const SETTINGS = ['bands', 'shift', 'att', 'rel', 'hiss', 'mix', 'level'];

/** Vocoder audio. Public so the panel can show the bands. */
export class VocoderAudio extends DspModule {
  /** How loud the voice is in each band now, from low to high, in volts. */
  bands: readonly number[] = [];
  private gate = false;

  /** Builds the jacks around the processor. */
  constructor(host: AudioHost, id: string, params: Record<string, number>) {
    super(host, id, params, VocoderDsp, 'vocoder', 2, SETTINGS);
    ['voice', 'carrier'].forEach((p, i) => this.input(p).connect(this.dspIn, 0, i));
    this.gateInput('hold', on => { this.gate = on; this.sendHold(); });
    this.dspOut.connect(this.output('out', this.gain(1)), 0);
  }

  private get held() { return this.gate || this.params.hold >= 0.5; }
  private sendHold() { this.setDsp({ hold: this.held ? 1 : 0 }); }

  protected onParam(k: string, v: number) {
    super.onParam(k, v);
    if (k === 'hold') this.setDsp({ hold: v >= 0.5 || this.gate ? 1 : 0 });
  }

  protected onPatched(p: string, on: boolean) { if (p === 'carrier') this.setDsp({ carOn: on ? 1 : 0 }); }
  protected onDspReady() { this.setDsp({ carOn: this.isPatched('carrier') ? 1 : 0, hold: this.held ? 1 : 0 }); }
  protected onDspMessage(msg: object) { if ('bands' in msg) this.bands = msg.bands as number[]; }
}

const vocoder: ModuleSpec = {
  def: {
    type: 'vocoder', name: 'VOCODER', full: 'Vocoder', hp: 13, color: moduleColor('vocoder'),
    params: [
      param('bands', 'Bands', 4, 24, 16, { step: 1, fmt: v => String(Math.round(v)) }),
      param('shift', 'Shift', -12, 12, 0, { fmt: v => (v > 0.05 ? '+' : '') + v.toFixed(1) + ' st' }),
      param('hiss', 'Consonants', 0, 1, 0.3),
      param('att', 'Attack', 0.001, 0.1, 0.004, { exp: true, fmt: sec }),
      param('rel', 'Release', 0.005, 1, 0.05, { exp: true, fmt: sec }),
      param('mix', 'Mix', 0, 1, 1),
      param('level', 'Level', 0, 2, 1),
      toggle('hold', 'Hold'),
    ],
    inputs: [port('voice', 'Voice'), port('carrier', 'Carrier'), port('hold', 'Hold', 'gate')],
    outputs: [port('out', 'Out')],
  },
  doc: {
    purpose: 'Makes a synth talk: one sound takes on the changing tone of another.',
    about: 'A vocoder listens to a voice in many narrow bands, from low to high, and plays the same bands of another sound, the carrier, as loud as they are in the voice. The words come from the voice and the notes from the carrier: the singing robot of many records. It need not be a voice: a drum loop makes a chord dance. The bars on the panel show how loud each band is now.',
    params: {
      bands: 'How many bands the sound is split into. Around 16 is clear; fewer sound rougher and older; more follow the voice closely, and take more computing.',
      shift: 'Moves the bands of the carrier up or down, in semitones, without changing its notes. Up sounds like a smaller mouth, down like a giant.',
      hiss: 'How much of the very highest part of the voice goes straight through. It carries s, t and f, and makes words easier to understand.',
      att: 'Attack: how fast a band opens when the voice gets louder there. Short keeps words sharp.',
      rel: 'Release: how fast a band closes again. Short is clear and dry; long smears the words into a pad.',
      mix: 'From the voice alone, as it came in, to the vocoder alone.',
      level: 'Volume of the output.',
      hold: 'Keeps the tone of this moment, such as a vowel, while the carrier plays on.',
    },
    inputs: {
      voice: 'The sound whose tone is taken: INPUT for a microphone, SAMPLER for a recording, or drums. It is not heard itself, except through Mix and Consonants.',
      carrier: 'The sound that is heard: best a rich one, such as the Saw of a VCO, or chords of them. While empty, noise takes its place, and the voice whispers.',
      hold: 'While this gate is on, the tone is held, as with the Hold button.',
    },
    outputs: { out: 'The carrier with the tone of the voice.' },
    usage: [
      'Singing robot: patch INPUT L to Voice and the Saw of a VCO, played from KEYS P V/O, to Carrier. Hold a chord and speak. Use headphones.',
      'Dancing chords: patch a drum loop from SAMPLER to Voice and held chords to Carrier.',
      'A pad from one word: say “aah”, press Hold, and play.',
    ],
    tips: [
      'If words are hard to understand, use a brighter carrier, raise Consonants and shorten Release.',
      'A little NOISE mixed into the carrier gives the high bands something to work with.',
      'Speak clearly and close to the microphone: a quiet voice makes a quiet vocoder.',
    ],
  },
  audio: VocoderAudio,
};

export default vocoder;
