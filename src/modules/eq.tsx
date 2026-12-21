// EQ: stereo equalizer with a low cut, two shelves and two movable bands, for making room for each sound in a mix.
import { useEffect, useRef } from 'react';
import { type AudioHost, AudioModule } from '../audio/AudioModule';
import { CUT_OFF, cuts, eqBands, eqGain, type EqBand } from '../core/eqCurve';
import { hz, param, port } from '../core/params';
import type { ModuleSpec } from '../core/types';
import { usePanel } from '../ui/context';
import { drawGrid, Grow, Ins, J, K, Knobs, Outs, PortRow, prepareCanvas } from '../ui/controls';
import { moduleColor } from '../core/moduleGroups';

/** How far each band goes up and down, in dB. */
const RANGE = 18;
/** The frequencies at the ends of the drawn curve, in Hz. */
const LOW = 20, HIGH = 20000;

const db = (v: number) => (v > 0.05 ? '+' : v < -0.05 ? '−' : '') + Math.abs(v).toFixed(1) + ' dB';
const width = (v: number) => v.toFixed(v < 1 ? 2 : 1);
/** The resonance as the browser takes it: that of a highpass in dB. */
const resonance = (b: EqBand) => (b.kind === 'highpass' ? 20 * Math.log10(b.q) : b.q);

/** Equalizer audio: the browser's filters one after another, on both channels at once. */
class EqAudio extends AudioModule {
  private readonly bands: BiquadFilterNode[];
  private readonly level: GainNode;
  /** Sends the left input to the right as well, while nothing is patched there. */
  private readonly toRight: GainNode;

  /** Builds the jacks and the filters between them. */
  constructor(host: AudioHost, id: string, params: Record<string, number>) {
    super(host, id, params);
    const both = this.own(new ChannelMergerNode(this.ctx, { numberOfInputs: 2 })), split = this.own(new ChannelSplitterNode(this.ctx, { numberOfOutputs: 2 }));
    const left = this.input('l');
    this.toRight = this.gain(1);
    left.connect(both, 0, 0);
    left.connect(this.toRight).connect(both, 0, 1);
    this.input('r').connect(both, 0, 1);
    this.bands = eqBands(params).map(b => this.own(new BiquadFilterNode(this.ctx, { type: b.kind, frequency: b.freq, gain: b.gain, Q: resonance(b) })));
    this.level = this.gain(1);
    let from: AudioNode = both;
    for (const node of [...this.bands, this.level]) { from.connect(node); from = node; }
    this.level.connect(split);
    split.connect(this.output('outl', this.gain(1)), 0);
    split.connect(this.output('outr', this.gain(1)), 1);
  }

  protected onParam(k: string, v: number) {
    if (k === 'level') { this.smooth(this.level.gain, 10 ** (v / 20)); return; }
    eqBands(this.params).forEach((b, i) => {
      const f = this.bands[i];
      if (f.type !== b.kind) f.type = b.kind;
      this.smooth(f.frequency, b.freq);
      this.smooth(f.gain, b.gain);
      this.smooth(f.Q, resonance(b));
    });
  }

  protected onPatched(port: string, on: boolean) { if (port === 'r') this.smooth(this.toRight.gain, on ? 0 : 1); }
}

/** What the knobs do to each frequency, with a dot at each band. */
function Curve() {
  const { mod } = usePanel();
  const cv = useRef<HTMLCanvasElement>(null), { params } = mod;
  useEffect(() => {
    const d = prepareCanvas(cv.current);
    if (!d) return;
    const { g, W, H } = d, bands = eqBands(params);
    const x = (f: number) => W * Math.log(f / LOW) / Math.log(HIGH / LOW), y = (gain: number) => H / 2 - gain / (RANGE + 4) * H / 2;
    drawGrid(g, W, H, 6, 4);
    g.strokeStyle = moduleColor('eq');
    g.lineWidth = 1.6;
    g.beginPath();
    for (let i = 0; i <= W; i++) g.lineTo(i, y(eqGain(bands, LOW * (HIGH / LOW) ** (i / W))));
    g.stroke();
    g.fillStyle = '#fff';
    for (const b of bands.slice(1)) { g.beginPath(); g.arc(x(b.freq), y(eqGain(bands, b.freq)), 2.4, 0, 2 * Math.PI); g.fill(); }
  }, [params]);
  return <canvas ref={cv} className="scope eqcurve" aria-label="How much each frequency is raised or lowered, from low to high" />;
}

function EqPanel() {
  return <>
    <Curve />
    <Knobs cols={4}>
      <K p="lg" /><K p="g1" /><K p="g2" /><K p="hg" />
      <K p="lf" size="sm" /><K p="f1" size="sm" /><K p="f2" size="sm" /><K p="hf" size="sm" />
      <K p="cut" size="sm" /><K p="q1" size="sm" /><K p="q2" size="sm" /><K p="level" size="sm" />
    </Knobs>
    <Grow />
    <PortRow><Ins><J p="l" /><J p="r" /></Ins><Outs><J p="outl" out /><J p="outr" out /></Outs></PortRow>
  </>;
}

const gain = (id: string, label: string) => param(id, label, -RANGE, RANGE, 0, { fmt: db });
const freq = (id: string, label: string, min: number, max: number, def: number, fmt = hz) => param(id, label, min, max, def, { exp: true, fmt });
const q = (id: string, label: string) => param(id, label, 0.3, 10, 0.8, { exp: true, fmt: width });

const eq: ModuleSpec = {
  def: {
    type: 'eq', name: 'EQ', full: 'Equalizer', hp: 14, color: moduleColor('eq'),
    params: [
      freq('cut', 'Low cut', CUT_OFF, 1000, CUT_OFF, v => (cuts(v) ? hz(v) : 'off')),
      freq('lf', 'Low freq', 30, 500, 100), gain('lg', 'Low'),
      freq('f1', 'Freq 1', 60, 4000, 400), gain('g1', 'Mid 1'), q('q1', 'Focus 1'),
      freq('f2', 'Freq 2', 400, 16000, 2500), gain('g2', 'Mid 2'), q('q2', 'Focus 2'),
      freq('hf', 'High freq', 1500, 16000, 8000), gain('hg', 'High'),
      gain('level', 'Level'),
    ],
    inputs: [port('l', 'L'), port('r', 'R')],
    outputs: [port('outl', 'L'), port('outr', 'R')],
  },
  doc: {
    purpose: 'Raises or lowers the lows, the mids and the highs of a sound.',
    about: 'A stereo equalizer. Low and High raise or lower everything below or above a frequency, and the two Mid bands a range around one. Low cut takes away what lies below it. The curve at the top shows it all together, from the lowest sounds at the left to the highest at the right. Its usual job is to make room in a mix: sounds that share a range cover each other, so lower that range in one of them.',
    params: {
      cut: 'Takes away everything below this frequency. At its lowest it is off. Use it on sounds that need no bass, so that the bass stays clear.',
      lf: 'Low works below this frequency.',
      lg: 'How much the lows are raised or lowered.',
      f1: 'The middle of the first band. Raise Mid 1 a lot and turn this to find where a sound booms or honks, then lower it there.',
      g1: 'How much the range around Freq 1 is raised or lowered.',
      q1: 'How narrow the first band is. Low values are wide and gentle, high ones pick out a single tone.',
      f2: 'The middle of the second band. Around 2 to 5 kHz it brings a sound to the front or pushes it back.',
      g2: 'How much the range around Freq 2 is raised or lowered.',
      q2: 'How narrow the second band is.',
      hf: 'High works above this frequency.',
      hg: 'How much the highs are raised or lowered: air and shine up, a darker sound down.',
      level: 'How loud the sound is after the bands. Turn it down when you have raised a lot.',
    },
    inputs: {
      l: 'Left input, or the only one: with nothing in R it goes to both sides.',
      r: 'Right input.',
    },
    outputs: { outl: 'Left output.', outr: 'Right output.' },
    usage: [
      'Patch the end of an instrument into L and R, and the outputs into AUDIO.',
      'A telephone: turn Low cut to about 500 Hz, High all the way down with High freq at 3 kHz, and Mid 1 up at 1.5 kHz.',
      'A fuller bass drum: raise Low at 70 Hz a little, and lower Mid 1 at 300 Hz.',
    ],
    tips: [
      'Lowering what you do not want often sounds better than raising what you do.',
      'Put it before COMP to keep deep notes from pumping the rest, or after it to shape the finished sound.',
    ],
  },
  audio: EqAudio,
  Panel: EqPanel,
};

export default eq;
