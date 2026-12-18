// COMP: stereo compressor with a sidechain input, for gluing a mix together and for pumping, ducking effects.
import { useRef } from 'react';
import { AudioHost } from '../audio/AudioModule';
import { CompDsp } from '../audio/compDsp';
import { DspModule } from '../audio/DspModule';
import { param, port, sec } from '../core/params';
import type { ModuleSpec } from '../core/types';
import { useAudio } from '../ui/context';
import { Grow, Ins, J, K, Knobs, Outs, PortRow } from '../ui/controls';
import { useRaf } from '../ui/hooks';
import { moduleColor } from '../core/moduleGroups';

const SETTINGS = ['thresh', 'ratio', 'att', 'rel', 'makeup'];
const db = (v: number) => (v > 0.05 ? '+' : '') + v.toFixed(1) + ' dB';

/** Compressor audio. Public so the panel's meter can read the gain reduction. */
export class CompAudio extends DspModule {
  private readonly meter: AnalyserNode;
  private readonly probe = new Float32Array(1);

  /** Builds the jacks around the processor. */
  constructor(host: AudioHost, id: string, params: Record<string, number>) {
    super(host, id, params, CompDsp, 'compressor', 3, SETTINGS, 3);
    ['l', 'r', 'sc'].forEach((p, i) => this.input(p).connect(this.dspIn, 0, i));
    this.dspOut.connect(this.output('outl', this.gain(1)), 0);
    this.dspOut.connect(this.output('outr', this.gain(1)), 1);
    const gr = this.output('gr', this.gain(1));
    this.dspOut.connect(gr, 2);
    this.meter = this.analyser(gr, 32);
  }

  /** The gain reduction now, in dB. */
  reduction() {
    this.meter.getFloatTimeDomainData(this.probe);
    return (this.probe[0] || 0) * 2;
  }

  protected onPatched(port: string, on: boolean) {
    if (port === 'r') this.setDsp({ inROn: on ? 1 : 0 });
    if (port === 'sc') this.setDsp({ scOn: on ? 1 : 0 });
  }

  protected onDspReady() { this.setDsp({ inROn: this.isPatched('r') ? 1 : 0, scOn: this.isPatched('sc') ? 1 : 0 }); }
}

/** A bar growing from the right with the gain reduction, 0–20 dB. */
function GrMeter() {
  const audio = useAudio<CompAudio>();
  const bar = useRef<HTMLSpanElement>(null);
  const txt = useRef<HTMLSpanElement>(null);
  useRaf(() => {
    const r = audio()?.reduction() ?? 0;
    if (bar.current) bar.current.style.width = Math.min(100, (r / 20) * 100) + '%';
    if (txt.current) txt.current.textContent = r >= 0.05 ? '−' + r.toFixed(1) + ' dB' : '0 dB';
  });
  return (
    <div className="grmeter" title="Gain reduction: how far the compressor is turning the sound down">
      <span className="grlabel">GR</span><div className="grtrack"><span ref={bar} /></div><span className="grval" ref={txt}>0 dB</span>
    </div>
  );
}

function CompPanel() {
  return <>
    <GrMeter />
    <Knobs cols={3}><K p="thresh" /><K p="ratio" /><K p="makeup" /></Knobs>
    <Knobs><K p="att" size="sm" /><K p="rel" size="sm" /></Knobs>
    <Grow />
    <PortRow><Ins><J p="l" /><J p="r" /></Ins><Outs><J p="outl" out /><J p="outr" out /></Outs></PortRow>
    <PortRow><Ins cols={1}><J p="sc" /></Ins><Outs cols={1}><J p="gr" out /></Outs></PortRow>
  </>;
}

const comp: ModuleSpec = {
  def: {
    type: 'comp', name: 'COMP', full: 'Compressor', hp: 10, color: moduleColor('comp'),
    params: [
      param('thresh', 'Threshold', -40, 0, -18, { fmt: db }),
      param('ratio', 'Ratio', 1, 20, 4, { exp: true, fmt: v => v.toFixed(1) + ':1' }),
      param('att', 'Attack', 0.0002, 0.1, 0.005, { exp: true, fmt: sec }),
      param('rel', 'Release', 0.02, 2, 0.2, { exp: true, fmt: sec }),
      param('makeup', 'Makeup', 0, 24, 0, { fmt: db }),
    ],
    inputs: [port('l', 'L'), port('r', 'R'), port('sc', 'Sidechain')],
    outputs: [port('outl', 'L'), port('outr', 'R'), port('gr', 'GR', 'cv')],
  },
  doc: {
    purpose: 'Evens out loudness and glues a mix together; can duck to a sidechain.',
    about: 'A compressor turns sounds down when they get loud, which evens out their level. Gently, it glues a mix together so the parts sound like one band; with Makeup gain after it, quiet details come forward. Patch a kick drum into Sidechain and the compressor listens to the kick instead: everything passing through ducks on every beat and swells back, the pumping sound of dance music. The GR meter shows how many decibels it is turning down.',
    params: {
      thresh: 'The level, in dB below a 5 V peak, above which compression starts. Lower means more of the sound is compressed.',
      ratio: 'How strongly it turns down above Threshold. 2:1 is gentle: 2 dB over gives 1 dB over. 20:1 is almost a limiter.',
      att: 'Attack: how fast it turns down when the sound gets loud. A slower attack lets the start of each drum hit through, which sounds punchier.',
      rel: 'Release: how fast it lets go afterwards. For pumping, set it so the sound swells back just before the next beat.',
      makeup: 'Gain after compression, to bring the level back up.',
    },
    inputs: {
      l: 'Left input, or the only input for a mono sound.',
      r: 'Right input. Normalled to L while empty.',
      sc: 'Sidechain: while patched, the level of this signal decides how much to turn down, instead of the input\'s own level. It is not heard.',
    },
    outputs: {
      outl: 'Left output, compressed.',
      outr: 'Right output, compressed.',
      gr: 'Gain reduction as a voltage: 1 V per 2 dB, up to 10 V. Use it to move something else in time with the pumping.',
    },
    usage: [
      'Glue: put a whole mix (MIX-8 L and R) through COMP before AUDIO, with Threshold about −20 dB, Ratio 2:1 to 4:1, and a little Makeup.',
      'Pumping: patch a pad through L and R, and a kick drum into Sidechain. Set Ratio high, Threshold low and Release about 0.2 s.',
      'Punchy drums: a 10–30 ms Attack lets each hit\'s click through before the body is compressed.',
    ],
    tips: [
      'Watch the GR meter: a few dB on the loudest moments is glue, 10 dB or more is an effect.',
      'FOLLOW can duck too, but COMP sounds smoother because it works in decibels, like a mixing desk.',
    ],
  },
  audio: CompAudio,
  Panel: CompPanel,
};

export default comp;
