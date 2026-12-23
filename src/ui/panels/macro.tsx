// The panel of MACRO (modules/macro.ts).
import { usePanel } from '../context';
import { Grow, Ins, J, K, Knobs, Outs, PortRow } from '../controls';
import { changedKnob } from '../../core/undoLabels';
import { MODELS } from '../../modules/macro';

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

/** The panel of MACRO. */
export default function MacroPanel() {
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
