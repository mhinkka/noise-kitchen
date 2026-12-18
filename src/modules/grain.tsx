// GRAIN: granular processor. Records what comes in and replays it as clouds of short grains.
import { useRef } from 'react';
import type { AudioHost } from '../audio/AudioModule';
import { DspModule } from '../audio/DspModule';
import { GrainDsp } from '../audio/grainDsp';
import { param, port, sec, toggle } from '../core/params';
import type { ModuleSpec } from '../core/types';
import { useAudio } from '../ui/context';
import { drawGrid, Grow, Ins, J, K, Knobs, Outs, PortRow, prepareCanvas, T } from '../ui/controls';
import { useRaf } from '../ui/hooks';
import { moduleColor } from '../core/moduleGroups';

/** Knobs the processor receives as settings. */
const SETTINGS = ['pos', 'size', 'density', 'pitch', 'spray', 'spread', 'mix', 'freeze'];
/** Control inputs, in the processor's channel order after left and right audio. */
const CV_INPUTS = ['pos', 'pitch', 'dens', 'frz', 'trig'];

/** What the processor last reported for the display. */
interface GrainView {
  /** Pairs of (position 0–1 back in time, loudness 0–1), one pair per live grain. */
  g: number[];
  frozen: boolean;
}

/** Granular audio. Public so the panel can read the grains for its display and clear the buffer. */
export class GrainAudio extends DspModule {
  /** The latest grain report from the processor. */
  readonly view: GrainView = { g: [], frozen: false };
  private readonly normal: GainNode;

  /** Builds the inputs, with R following L while R is empty, and the stereo outputs. */
  constructor(host: AudioHost, id: string, params: Record<string, number>) {
    super(host, id, params, GrainDsp, 'grain-cloud', 2 + CV_INPUTS.length, SETTINGS);
    const l = this.input('l'), r = this.input('r');
    l.connect(this.dspIn, 0, 0);
    r.connect(this.dspIn, 0, 1);
    this.normal = this.gain(1); // a copy of L into the right channel while R is empty
    l.connect(this.normal).connect(this.dspIn, 0, 1);
    CV_INPUTS.forEach((p, i) => this.input(p).connect(this.dspIn, 0, 2 + i));
    this.dspOut.connect(this.output('l', this.gain(1)), 0);
    this.dspOut.connect(this.output('r', this.gain(1)), 1);
  }

  /** Empties the buffer and silences every grain. */
  clear() { this.clearDsp(); }

  protected onDspMessage(m: object) { Object.assign(this.view, m); }

  protected onPatched(port: string, on: boolean) {
    if (port === 'r') this.smooth(this.normal.gain, on ? 0 : 1);
  }
}

/**
 * The buffer display: time runs from the oldest sound (left) to the newest (right), and each live grain
 * is a dot at the place it is reading, brighter while it is loud. Frozen buffers turn the display blue.
 */
function GrainDisplay() {
  const audio = useAudio<GrainAudio>();
  const ref = useRef<HTMLCanvasElement>(null);
  useRaf(() => {
    const c = prepareCanvas(ref.current);
    if (!c) return;
    const { g, W, H } = c;
    drawGrid(g, W, H, 4, 1);
    const v = audio()?.view;
    if (!v) return;
    const col = v.frozen ? '#5ab4ff' : '#9dffb0';
    g.fillStyle = col;
    g.fillRect(W - 2, 0, 2, H); // the write head
    for (let i = 0; i < v.g.length; i += 2) {
      const x = (1 - v.g[i]) * W, loud = v.g[i + 1];
      const y = H * (0.15 + 0.7 * ((i * 0.618) % 1)); // spread the dots out so overlapping grains stay visible
      g.globalAlpha = 0.25 + 0.75 * loud;
      g.beginPath();
      g.arc(x, y, 2 + 3 * loud, 0, Math.PI * 2);
      g.fill();
    }
    g.globalAlpha = 1;
  });
  return <canvas ref={ref} className="scope grainview" aria-label="Grains in the buffer" />;
}

function GrainPanel() {
  const audio = useAudio<GrainAudio>();
  return <>
    <GrainDisplay />
    <Knobs cols={4}><K p="pos" /><K p="size" /><K p="density" /><K p="pitch" /></Knobs>
    <Knobs cols={4}><K p="spray" size="sm" /><K p="spread" size="sm" /><K p="mix" size="sm" />
      <div className="grainbtns"><T p="freeze" /><button className="tg" data-tip-title="Clear"
        data-tip="Empties the buffer at once: the grains fall silent until new sound comes in." onClick={() => audio()?.clear()}>Clear</button></div>
    </Knobs>
    <Grow />
    <PortRow>
      <Ins cols={4}><J p="l" /><J p="r" /><J p="pos" /><J p="pitch" /><J p="dens" /><J p="frz" /><J p="trig" /></Ins>
      <Outs cols={1}><J p="l" out /><J p="r" out /></Outs>
    </PortRow>
  </>;
}

const grain: ModuleSpec = {
  def: {
    type: 'grain', name: 'GRAIN', full: 'Granular processor', hp: 15, color: moduleColor('grain'),
    params: [
      param('pos', 'Position', 0, 1, 0.2),
      param('size', 'Size', 0.01, 0.5, 0.12, { exp: true, fmt: sec }),
      param('density', 'Density', 0, 80, 20, { fmt: v => (v < 0.05 ? 'trig only' : v.toFixed(v < 10 ? 1 : 0) + ' /s') }),
      param('pitch', 'Pitch', -24, 24, 0, { step: 1, fmt: v => (v > 0 ? '+' : '') + v + ' st' }),
      param('spray', 'Spray', 0, 1, 0.05),
      param('spread', 'Spread', 0, 1, 0.5),
      param('mix', 'Mix', 0, 1, 1),
      toggle('freeze', 'Freeze'),
    ],
    inputs: [port('l', 'L'), port('r', 'R'), port('pos', 'Pos', 'cv'), port('pitch', 'Pitch', 'cv'), port('dens', 'Dens', 'cv'),
      port('frz', 'Frz', 'gate'), port('trig', 'Trig', 'gate')],
    outputs: [port('l', 'L'), port('r', 'R')],
  },
  doc: {
    purpose: 'Chops recent sound into tiny grains: clouds, textures and freezes.',
    about: 'A granular processor. It keeps recording the last 4 seconds of what you patch in, and plays it back as a cloud of tiny overlapping slices called grains. Long grains at the recorded pitch smear a melody into a wash; short, dense grains turn any sound into shimmering texture; Freeze holds one moment and lets you play inside it. The display shows the buffer from oldest (left) to newest (right), and a dot where each grain is playing.',
    params: {
      pos: 'Where in the recorded past the grains start: at 0 just behind what you hear now, at 100% about 4 seconds back.',
      size: 'How long each grain lasts. Below 50 ms grains blur into texture and buzz; above 200 ms you hear recognisable pieces of the input.',
      density: 'How many grains start each second. Low values give sparse, separate echoes; high values a dense cloud. At the far left only the Trig input starts grains.',
      pitch: 'Transposes every grain in semitones, without changing how long it lasts. +12 plays an octave up, −12 an octave down.',
      spray: 'Scatters each grain’s start around Position at random, so the cloud blends many moments instead of repeating one.',
      spread: 'Places each grain at a random spot in the stereo field: 0 keeps them in the middle, 100% anywhere from left to right.',
      mix: 'Balance between the dry input (0) and the grains (100%).',
      freeze: 'Stops recording. The buffer keeps what it holds, and the grains go on playing it as long as you like.',
    },
    inputs: {
      l: 'Left audio input. With R empty it feeds both sides.',
      r: 'Right audio input.',
      pos: 'Moves Position: ±5 V moves it by half the buffer. Patch a slow LFO to drift through the past.',
      pitch: 'Transposes the grains, 1 V per octave, added to the Pitch knob. Patch a sequencer to play melodies from the frozen buffer.',
      dens: 'Changes Density: every 2.5 V doubles it, −2.5 V halves it.',
      frz: 'Freezes the buffer while the gate is high.',
      trig: 'Each rising gate starts a grain at once, on top of those Density starts. With Density at the far left, a clock here makes rhythmic grains.',
    },
    outputs: {
      l: 'Left output: dry input and grains, as set by Mix.',
      r: 'Right output.',
    },
    usage: [
      'Patch a sound into L, for example a VCA after a played voice, or INPUT for your microphone.',
      'Patch L and R out into AUDIO, or into PLATE first for a vast space.',
      'Play something, then turn Size, Density and Position to hear it become a cloud.',
      'Press Freeze to hold the moment, and turn Pitch and Position to play inside it.',
    ],
    tips: [
      'Spray and Spread at about 50% give the classic shimmering granular cloud.',
      'Pitch at +12 with a long Size and PLATE after it makes a bright, choir-like shimmer.',
      'A clock into Trig with Density at the far left turns any sound into rhythmic stutters.',
    ],
  },
  audio: GrainAudio,
  Panel: GrainPanel,
};

export default grain;
