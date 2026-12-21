// CHORUS: stereo chorus, flanger and phaser in one module, chosen by mode.
import { AudioHost } from '../audio/AudioModule';
import { ChorusDsp } from '../audio/chorusDsp';
import { DspModule } from '../audio/DspModule';
import { bip, hz, param, port } from '../core/params';
import type { ModuleSpec } from '../core/types';
import { usePanel } from '../ui/context';
import { Grow, Ins, J, K, Knobs, Outs, PortRow } from '../ui/controls';
import { moduleColor } from '../core/moduleGroups';
import { changedKnob } from '../core/undoLabels';

const SETTINGS = ['mode', 'rate', 'depth', 'fb', 'mix'];
const MODES = ['Chorus', 'Flanger', 'Phaser'];
const MODE_DOCS = [
  'Chorus: two slightly delayed, gently wobbling copies of the sound, so one voice sounds like several playing together. Wide and lush on pads and strings.',
  'Flanger: a very short delay swept up and down, with feedback: the whooshing jet-plane sound. Strongest on bright sounds and drums.',
  'Phaser: six all-pass filters swept together, making moving notches in the spectrum: a swirling, liquid sound, classic on electric piano.',
];

/** Modulation effect audio: a processor with L, R and Rate CV as inputs and two outputs. */
class ChorusAudio extends DspModule {
  /** Builds the jacks around the processor. */
  constructor(host: AudioHost, id: string, params: Record<string, number>) {
    super(host, id, params, ChorusDsp, 'chorus-flanger-phaser', 3, SETTINGS);
    ['l', 'r', 'rate'].forEach((p, i) => this.input(p).connect(this.dspIn, 0, i));
    this.dspOut.connect(this.output('outl', this.gain(1)), 0);
    this.dspOut.connect(this.output('outr', this.gain(1)), 1);
  }

  protected onPatched(port: string, on: boolean) {
    if (port === 'r') this.setDsp({ inROn: on ? 1 : 0 });
  }

  protected onDspReady() { this.setDsp({ inROn: this.isPatched('r') ? 1 : 0 }); }
}

/** The three modes as a row of buttons. */
function ModePicker() {
  const { mod, spec, a } = usePanel();
  const current = Math.round(mod.params.mode ?? 0);
  return (
    <div className="models fxmodes" role="radiogroup" aria-label="CHORUS mode">
      {MODES.map((name, i) => (
        <button key={name} role="radio" aria-checked={i === current} className={'model' + (i === current ? ' on' : '')}
          data-tip-title={`${spec.def.name} mode: ${name}`} data-tip={MODE_DOCS[i]}
          onClick={() => { a.begin(changedKnob(mod, 'mode')); a.setParam(mod.id, 'mode', i); }}>{name}</button>
      ))}
    </div>
  );
}

function ChorusPanel() {
  return <>
    <ModePicker />
    <Knobs><K p="rate" /><K p="depth" /><K p="fb" /><K p="mix" /></Knobs>
    <Grow />
    <PortRow><Ins><J p="l" /><J p="r" /></Ins><Outs><J p="outl" out /><J p="outr" out /></Outs></PortRow>
    <Ins cols={1}><J p="rate" /></Ins>
  </>;
}

const chorus: ModuleSpec = {
  def: {
    type: 'chorus', name: 'CHORUS', full: 'Chorus, flanger, phaser', hp: 10, color: moduleColor('chorus'),
    params: [
      param('mode', 'Mode', 0, 2, 0, { step: 1, fmt: v => MODES[Math.round(v)] ?? '' }),
      param('rate', 'Rate', 0.02, 8, 0.4, { exp: true, fmt: hz }),
      param('depth', 'Depth', 0, 1, 0.5),
      param('fb', 'Feedback', -0.95, 0.95, 0.3, { fmt: bip }),
      param('mix', 'Mix', 0, 1, 0.5),
    ],
    inputs: [port('l', 'L'), port('r', 'R'), port('rate', 'Rate CV', 'cv')],
    outputs: [port('outl', 'L'), port('outr', 'R')],
  },
  doc: {
    purpose: 'Chorus, flanger and phaser: widens and animates a sound.',
    about: 'Three classic modulation effects in one module. Each mixes the sound with a copy that is constantly being changed by a slow internal LFO, which makes a still sound move and shimmer. The right channel\'s LFO runs a quarter cycle behind the left, so even a mono sound comes out wide in stereo. Pick Chorus for thickness, Flanger for a sweeping whoosh, or Phaser for a swirl.',
    params: {
      mode: 'Which effect: Chorus, Flanger or Phaser.',
      rate: 'Speed of the sweep. Slow (under 1 Hz) is smooth and gentle; fast gives vibrato and warble.',
      depth: 'How far the sweep goes: from subtle to seasick.',
      fb: 'Feedback, for Flanger and Phaser: feeds the effect back into itself for a sharper, more resonant sweep. Negative values give a hollower sound. Chorus ignores it.',
      mix: 'Balance between the dry sound and the effect. 50% gives the strongest flanging and phasing.',
    },
    inputs: {
      l: 'Left input, or the only input for a mono sound.',
      r: 'Right input. Normalled to L while empty.',
      rate: 'Rate CV: speeds up the sweep by one octave per volt.',
    },
    outputs: {
      outl: 'Left output.',
      outr: 'Right output. Patch both into AUDIO L and R to hear the stereo width.',
    },
    usage: [
      'Lush pad: patch a pad or strings voice into L, and both outputs into AUDIO L and R, in Chorus mode.',
      'Jet sweep: put a drum loop or noise through Flanger mode with Feedback around 70%.',
      'Swirl: run an electric piano or organ through Phaser mode with a slow Rate.',
    ],
    tips: [
      'A very slow Rate in Flanger mode makes a sweep that takes several bars, great for a build-up.',
      'Patch an envelope into Rate CV to make the sweep race on each note.',
    ],
    extra: { mode: { label: 'Mode buttons', text: 'Choose Chorus, Flanger or Phaser.' } },
  },
  audio: ChorusAudio,
  Panel: ChorusPanel,
};

export default chorus;
