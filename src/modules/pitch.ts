// PITCH: moves the pitch of any sound up or down without changing its speed.
import type { AudioHost } from '../audio/AudioModule';
import { PitchDsp } from '../audio/pitchDsp';
import { StereoDspModule } from '../audio/StereoDspModule';
import { moduleColor } from '../core/moduleGroups';
import { param, port, sec } from '../core/params';
import type { ModuleSpec } from '../core/types';

const SETTINGS = ['semi', 'fine', 'window', 'mix'];
/** A whole number with its sign, and a unit. */
const signed = (unit: string) => (v: number) => `${v > 0 ? '+' : ''}${Math.round(v)} ${unit}`;

/** Pitch shifter audio: a processor with L, R and V/Oct as inputs and two outputs. */
class PitchAudio extends StereoDspModule {
  constructor(host: AudioHost, id: string, params: Record<string, number>) {
    super(host, id, params, PitchDsp, 'pitch-shifter', SETTINGS, ['voct']);
  }
}

const pitch: ModuleSpec = {
  def: {
    type: 'pitch', name: 'PITCH', full: 'Pitch shifter', hp: 8, color: moduleColor('pitch'),
    params: [
      param('semi', 'Semitones', -24, 24, 12, { step: 1, fmt: signed('st') }),
      param('fine', 'Fine', -100, 100, 0, { step: 1, fmt: signed('ct') }),
      param('window', 'Window', 0.01, 0.1, 0.04, { exp: true, fmt: sec }),
      param('mix', 'Mix', 0, 1, 0.5),
    ],
    inputs: [port('l', 'L'), port('r', 'R'), port('voct', 'V/Oct', 'cv')],
    outputs: [port('outl', 'L'), port('outr', 'R')],
  },
  doc: {
    purpose: 'Moves any sound up or down in pitch, for harmonies, octaves and shimmer.',
    about: 'A pitch shifter plays a sound higher or lower while it goes on at the same speed. Mixed with the sound itself it adds a second voice: an octave below a guitar, a fifth above a synth, or with only Fine turned a little, a wide double. It works on finished sound, so it can follow a microphone, a recording or a drum loop, where there is no pitch voltage to change.',
    params: {
      semi: 'How far the pitch moves, in semitones: 12 is an octave up, −12 one down, 7 a fifth up.',
      fine: 'Fine tuning in cents, hundredths of a semitone. 5 to 15 alone, with Mix in the middle, thickens a sound.',
      window: 'How much of the sound it works on at a time. Short stays close to drums and quick notes, long is smoother for chords and low notes, but blurs what is quick.',
      mix: 'Balance between the sound as it came and the shifted one.',
    },
    inputs: { l: 'Left input, or the only input for a mono sound.', r: 'Right input. It takes L while empty.', voct: 'Moves the pitch by one octave per volt, on top of Semitones. Patch a sequencer or KEYS here to play the sound like a keyboard.' },
    outputs: { outl: 'Left output.', outr: 'Right output. Without a cable in R it is the same as L.' },
    usage: [
      'Octave: patch a lead into L with Semitones at −12 and Mix at 50%, for a bass under every note.',
      'Shimmer: patch a PLATE output into L at +12 semitones and full Mix, and send the result back into PLATE through a MIX at a low level. Each round of the reverb climbs an octave.',
      'Harmony for a voice: patch INPUT into L and choose 4 or 7 semitones.',
    ],
    tips: [
      'Large shifts of a voice sound like a giant or a cartoon, as its vowels move along.',
      'A shifted sound comes a few hundredths of a second late, which is heard on drums: use a short Window there.',
      'To change the pitch of a VCO or a SAMPLER, change its V/Oct instead: that has no side effects.',
    ],
  },
  audio: PitchAudio,
};

export default pitch;
