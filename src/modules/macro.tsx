// MACRO: a macro oscillator with sixteen synthesis models, each played with Harmonics, Timbre and
// Morph, and a built-in low-pass gate. The sound is computed by MacroDsp.
import type { AudioHost } from '../audio/AudioModule';
import { DspModule } from '../audio/DspModule';
import { MacroDsp } from '../audio/macroDsp';
import { bip, noteName, param, pct, port } from '../core/params';
import type { ModuleSpec } from '../core/types';
import { usePanel } from '../ui/context';
import { Grow, Ins, J, K, Knobs, Outs, PortRow } from '../ui/controls';
import { moduleColor } from '../core/moduleGroups';
import { changedKnob } from '../core/undoLabels';

/** Model names, short for the panel, in the order of MacroDsp's models. */
const MODELS = ['VA', 'Shaper', 'FM', 'Grain', 'Harm', 'Table', 'Chord', 'Vowel', 'Swarm', 'Noise', 'Dust', 'String', 'Modal', 'Kick', 'Snare', 'Hat'];

/** What each model is, and what Harmonics, Timbre and Morph do in it. */
const MODEL_DOCS = [
  'Virtual analog: a pulse and a saw. Harmonics detunes the saw up to an octave either way, Timbre narrows the pulse, Morph crossfades pulse to saw. Aux: both mixed equally.',
  'Waveshaper: a triangle driven into a wavefolder and a clipper. Harmonics crossfades folding to clipping, Timbre sets the drive, Morph offsets the wave for asymmetry. Aux: a harsher fold.',
  'Two-operator FM. Harmonics picks the modulator ratio (0.5 to 8), Timbre the modulation index, Morph the modulator feedback. Aux: the carrier an octave down.',
  'Grain formant: a formant burst restarted every cycle, like a vocal or VOSIM tone. Harmonics sets the second formant, Timbre the formant frequency, Morph the burst length. Aux: one formant only.',
  'Harmonic: additive synthesis with 16 sine harmonics. Timbre moves the loudest harmonic, Morph widens the group, Harmonics removes even harmonics. Aux: odd harmonics only.',
  'Wavetable: eight tables from sine to metallic. Timbre scans the tables, Harmonics bends the phase, Morph reduces the bit depth for a lo-fi edge. Aux: the clean, unbent table.',
  'Chords: four-voice chords. Harmonics picks one of 11 chords (octaves, fifths, sus4, minor, m7, m9, m11, 6/9, maj9, maj7, major), Timbre the inversion, Morph the wave from saw to square to organ. Aux: the root an octave down.',
  'Vowels: a buzz through three formant filters. Timbre moves through the vowels A, E, I, O, U, Harmonics shifts the formants for a smaller or larger voice, Morph turns the buzz into breath. Aux: the raw buzz.',
  'Swarm: eight sine/saw voices. Harmonics detunes them up to seven semitones apart, Timbre sets how fast they swell, Morph crossfades saw to sine. Aux: the sines only.',
  'Filtered noise through a resonant filter that follows the pitch. Timbre moves the filter around the pitch, Harmonics sets the resonance, Morph sweeps low-pass to band-pass to high-pass. Aux: a second band a fifth above.',
  'Particles: random clicks ringing a resonant filter, like rain or crackle. Timbre sets the density, Harmonics randomises each click\'s pitch, Morph the resonance. Aux: the raw clicks.',
  'String: a plucked string, struck by Trig, or bowed while Trig is unplugged. Harmonics adds stiffness for an inharmonic, metallic pluck, Timbre the brightness, Morph how long it rings. Aux: a pickup at another point.',
  'Modal: six resonant modes struck by Trig (or blown while Trig is unplugged), from a marimba to a bell. Harmonics moves the partials from harmonic to bell-like, Timbre the brightness, Morph the decay. Aux: the lowest modes.',
  'Bass drum, struck by Trig. Harmonics sets the pitch sweep and click, Timbre the drive, Morph the decay. Aux: the clean sine body.',
  'Snare drum, struck by Trig. Harmonics balances the drum body against the snares, Timbre tunes the snare noise, Morph the decay. Aux: the snares only.',
  'Hi-hat, struck by Trig. Harmonics crossfades metallic tones to noise, Timbre tunes the brightness, Morph the decay. Aux: a longer, open hat.',
];

/** Knobs that are settings of the oscillator itself. */
const SETTINGS = ['model', 'freq', 'harm', 'timbre', 'morph', 'tcv', 'fmcv', 'mcv', 'decay', 'color'];

/** Order of the processor's input channels. */
const CHANNELS = ['voct', 'fm', 'harm', 'timbre', 'morph', 'model', 'trig', 'level'];

/** Macro oscillator audio: the inputs feed the processor, whose two channels are Out and Aux. */
class MacroAudio extends DspModule {
  /** Builds the inputs and outputs around the processor. */
  constructor(host: AudioHost, id: string, params: Record<string, number>) {
    super(host, id, params, MacroDsp, 'macro-osc', CHANNELS.length, SETTINGS);
    CHANNELS.forEach((cv, i) => this.input(cv).connect(this.dspIn, 0, i));
    this.dspOut.connect(this.output('out', this.gain(1)), 0);
    this.dspOut.connect(this.output('aux', this.gain(1)), 1);
  }

  protected onPatched(port: string, on: boolean) {
    if (port === 'trig') this.setDsp({ trigOn: on ? 1 : 0 });
    if (port === 'level') this.setDsp({ levelOn: on ? 1 : 0 });
  }

  protected onDspReady() {
    this.setDsp({ trigOn: this.isPatched('trig') ? 1 : 0, levelOn: this.isPatched('level') ? 1 : 0 });
  }
}

/** The sixteen models as two banks of buttons: pitched (green) and noise and percussion (orange). */
function ModelPicker() {
  const { mod, spec, a } = usePanel();
  const current = Math.round(mod.params.model ?? 0);
  return (
    <div className="models" role="radiogroup" aria-label="MACRO model">
      {MODELS.map((name, i) => (
        <button key={name} role="radio" aria-checked={i === current}
          className={'model' + (i >= 8 ? ' perc' : '') + (i === current ? ' on' : '')}
          data-tip-title={`${spec.def.name} model ${i + 1}: ${name}`} data-tip={MODEL_DOCS[i]}
          onClick={() => { a.begin(changedKnob(mod, 'model')); a.setParam(mod.id, 'model', i); }}>{name}</button>
      ))}
    </div>
  );
}

function MacroPanel() {
  return <>
    <ModelPicker />
    <Knobs cols={4}><K p="freq" size="lg" /><K p="harm" size="lg" /><K p="timbre" /><K p="morph" /></Knobs>
    <Knobs cols={5}><K p="tcv" size="sm" /><K p="fmcv" size="sm" /><K p="mcv" size="sm" /><K p="decay" size="sm" /><K p="color" size="sm" /></Knobs>
    <Grow />
    <PortRow>
      <Ins cols={4}><J p="voct" /><J p="fm" /><J p="harm" /><J p="timbre" /><J p="morph" /><J p="model" /><J p="trig" /><J p="level" /></Ins>
      <Outs cols={1}><J p="out" out /><J p="aux" out /></Outs>
    </PortRow>
  </>;
}

const macro: ModuleSpec = {
  def: {
    type: 'macro', name: 'MACRO', full: 'Macro oscillator', hp: 22, color: moduleColor('macro'), poly: true,
    params: [
      param('model', 'Model', 0, 15, 0, { step: 1, fmt: v => MODELS[Math.round(v)] ?? '' }),
      param('freq', 'Freq', -48, 48, 0, { step: 1, fmt: noteName }),
      param('harm', 'Harmonics', 0, 1, 0.5),
      param('timbre', 'Timbre', 0, 1, 0.5),
      param('morph', 'Morph', 0, 1, 0.5),
      param('tcv', 'Timb CV', -1, 1, 0, { fmt: bip }),
      param('fmcv', 'FM', -1, 1, 0, { fmt: bip }),
      param('mcv', 'Morph CV', -1, 1, 0, { fmt: bip }),
      param('decay', 'LPG dec', 0, 1, 0.5, { fmt: pct }),
      param('color', 'LPG col', 0, 1, 0.5, { fmt: pct }),
    ],
    inputs: [
      port('voct', 'V/Oct', 'cv'), port('fm', 'FM', 'cv'), port('harm', 'Harm', 'cv'), port('timbre', 'Timbre', 'cv'),
      port('morph', 'Morph', 'cv'), port('model', 'Model', 'cv'), port('trig', 'Trig', 'gate'), port('level', 'Level', 'cv'),
    ],
    outputs: [port('out', 'Out'), port('aux', 'Aux')],
  },
  doc: {
    purpose: 'An oscillator with sixteen sound models, from analog tones to bells and drums.',
    about: 'A macro oscillator in the style of the well-known Eurorack "macro" voices: sixteen synthesis models, from virtual analog, FM and wavetables to chords, vowels, plucked strings, bells and drums. Every model is played with the same three controls, Harmonics, Timbre and Morph, so you can explore a lot of sound with a few knobs. A built-in low-pass gate can turn any model into a plucked, percussive voice.',
    params: {
      model: 'The synthesis model. Pick one of the sixteen with the buttons: green ones are pitched, orange ones are noise and percussion.',
      freq: 'Pitch, ±4 octaves around C4. V/Oct adds to it.',
      harm: 'The first macro control. What it does depends on the model; hover a model button for details.',
      timbre: 'The second macro control, usually the brightness or the main tone colour of the model.',
      morph: 'The third macro control, usually a second, complementary change of tone (or the decay, on percussive models).',
      tcv: 'Attenuverter for the Timbre input: how much, and in which direction, its voltage moves Timbre.',
      fmcv: 'Attenuverter for the FM input: at +100%, 1 V raises the pitch an octave.',
      mcv: 'Attenuverter for the Morph input.',
      decay: 'Decay of the built-in low-pass gate after each trigger, from a short blip to several seconds. Used while Trig is patched.',
      color: 'Character of the low-pass gate: left it only changes the volume (a VCA), right it also closes a filter, like a vactrol gate.',
    },
    inputs: {
      voct: 'Pitch, 1 V per octave, for example from KEYS V/Oct or SEQ V/Oct.',
      fm: 'Frequency modulation, scaled by the FM knob.',
      harm: 'Control voltage added to Harmonics: 10 V spans its whole range.',
      timbre: 'Control voltage for Timbre, scaled by the Timb CV knob.',
      morph: 'Control voltage for Morph, scaled by the Morph CV knob.',
      model: 'Control voltage added to the model: 10 V sweeps through all sixteen.',
      trig: 'Trigger at 1 V or more. It strikes the percussive models (String to Hat) and pings the low-pass gate on the others. While it is unplugged, the pitched models play continuously, String and Modal are bowed continuously, and every new note on V/Oct (or a new model) strikes the percussive models.',
      level: 'Level of the low-pass gate, 0–8 V: opens it like a VCA and filter, or sets the accent of the drums. Without Trig, an envelope here makes a low-pass gate voice.',
    },
    outputs: {
      out: 'Main output, ±5 V.',
      aux: 'Auxiliary output: a variant of the model, described on each model button.',
    },
    usage: [
      'Patch KEYS V/Oct into V/Oct and Out into a VCA or AUDIO. Pick a green model and turn Harmonics, Timbre and Morph.',
      'For a plucked voice, also patch KEYS Gate into Trig, then set LPG dec and LPG col.',
      'For drums, pick Kick, Snare or Hat and patch a SEQ Gate into Trig. Without a Trig cable, they are struck by each new V/Oct note.',
    ],
    tips: [
      'Patch an LFO into Timbre and turn Timb CV up for a moving, evolving tone.',
      'The Aux output often makes a good second voice: patch Out and Aux into AUDIO L and R for stereo.',
      'Patch a slow LFO into Model to wander through the sixteen models.',
    ],
  },
  audio: MacroAudio,
  Panel: MacroPanel,
};

export default macro;
