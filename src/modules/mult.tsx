// MULT: buffered multiple. Two sections, each copying its input to four outputs; In B takes In A
// while it is empty, so one signal can go to eight places.
import { AudioHost, AudioModule } from '../audio/AudioModule';
import { port } from '../core/params';
import type { ModuleSpec } from '../core/types';
import { Grow, Ins, J, Outs, PortRow } from '../ui/controls';
import { moduleColor } from '../core/moduleGroups';

const SECTIONS = ['a', 'b'] as const;
const OUTS = [1, 2, 3, 4] as const;

/** Multiple audio: each output is a unity-gain copy of its section's input. */
class MultAudio extends AudioModule {
  /** Carries In A into section B while In B is empty. */
  private readonly normal: GainNode;

  /** Creates both sections and the link from In A to section B. */
  constructor(host: AudioHost, id: string, params: Record<string, number>) {
    super(host, id, params);
    const [inA, inB] = SECTIONS.map(s => this.input('in' + s));
    this.normal = this.gain(1);
    inA.connect(this.normal);
    SECTIONS.forEach(s => {
      const bus = this.gain(1);
      (s === 'a' ? inA : inB).connect(bus);
      if (s === 'b') this.normal.connect(bus);
      for (const o of OUTS) bus.connect(this.output(s + o, this.gain(1)));
    });
  }

  /** What is planned at the input its outputs copy. */
  plannedVolts(port: string, voice: number, t: number) {
    return this.host.sourceVolts(this.id, port[0] === 'b' && this.isPatched('inb') ? 'inb' : 'ina', voice, t);
  }

  protected onPatched(p: string, on: boolean) {
    // A cable in In B takes section B over from the copy of In A
    if (p === 'inb') this.setNow(this.normal.gain, on ? 0 : 1);
  }
}

function MultPanel() {
  return <>
    <Grow />
    {SECTIONS.map(s => (
      <div key={s} className="multsec">
        <PortRow><Ins cols={1}><J p={'in' + s} /></Ins><Outs cols={2}>{OUTS.map(o => <J key={o} p={s + o} out />)}</Outs></PortRow>
      </div>
    ))}
  </>;
}

const mult: ModuleSpec = {
  def: {
    type: 'mult', name: 'MULT', full: 'Buffered multiple', hp: 8, color: moduleColor('mult'),
    params: [],
    inputs: SECTIONS.map(s => port('in' + s, 'In ' + s.toUpperCase(), 'cv')),
    outputs: SECTIONS.flatMap(s => OUTS.map(o => port(s + o, `${s.toUpperCase()}${o}`, 'cv'))),
  },
  doc: {
    purpose: 'Copies one signal to several outputs.',
    about: 'A buffered multiple, the simplest utility in a Eurorack case: each section copies its input, unchanged, to four outputs. In B takes the signal from In A while nothing is plugged into it, so one signal can go to eight places. Any signal works: audio, pitch, gates and control voltages. In this rack an output can already feed several cables, so MULT is mostly for keeping a patch tidy: one cable carries a signal across the rack to a MULT, and short cables go on from there. Inside a sub-patch it also gives one of the sub-patch’s own jacks a single place to spread from.',
    params: {},
    inputs: {
      ina: 'Section A input. It also feeds section B while In B is empty.',
      inb: 'Section B input. Plugging it in replaces the copy of In A in section B.',
    },
    outputs: Object.fromEntries(SECTIONS.flatMap(s => OUTS.map(o => [s + o, s === 'a' ? 'A copy of In A.' : 'A copy of In B, or of In A while In B is empty.']))),
    usage: [
      'Patch a sequencer’s V/Oct into In A, then A1, A2 and A3 into three VCOs, so they play the same notes.',
      'Patch a clock into In A and send A1 to A4 to drum modules across the rack.',
      'Use the two sections for two different signals, for example a pitch in A and a gate in B.',
    ],
    tips: [
      'A copy is exact, so a pitch sent through MULT keeps the VCOs in tune with each other.',
      'To turn a copy up, down or upside down, follow it with ATTEN.',
    ],
  },
  audio: MultAudio,
  Panel: MultPanel,
};

export default mult;
