// TURING: a random looping sequencer. A shift register replays its last Length steps, changing a bit
// now and then by chance, so a random melody repeats and slowly evolves.
import { type AudioHost, AudioModule } from '../audio/AudioModule';
import { Transposer } from '../audio/transposer';
import { clamp, param, port } from '../core/params';
import { TRANSPOSE_JACK, transposeDocs, transposeJackDoc, transposeParams, transposePort } from '../core/transpose';
import type { ModuleSpec } from '../core/types';
import { moduleColor } from '../core/moduleGroups';

/** Bits in the register: the most steps a loop can have. */
export const BITS = 16;

/** Turing machine audio. Public so the panel can show the register. */
export class TuringAudio extends AudioModule {
  private readonly cv: ConstantSourceNode;
  private readonly moved: Transposer;
  private readonly chgIn: AnalyserNode;
  private readonly probe = new Float32Array(1);
  /** The register: bit 0 is the newest step. Starts random. */
  private reg = Math.floor(Math.random() * 65536);
  /** Recent register values as [time, register], for the display. */
  private marks: [number, number][] = [];

  /** Creates the jacks. */
  constructor(host: AudioHost, id: string, params: Record<string, number>) {
    super(host, id, params);
    this.moved = new Transposer(host, id, this.params);
    this.cv = this.constant(this.volts());
    const out = this.output('cv', this.gain(1));
    this.cv.connect(out);
    this.input(TRANSPOSE_JACK).connect(out);
    this.gateOutput('gate');
    this.gateOutput('inv');
    this.chgIn = this.analyser(this.input('chg'), 32);
    this.countInput('clk', (on, t) => this.clock(on, Math.max(t, this.ctx.currentTime)));
    this.marks.push([0, this.reg]);
  }

  /** The register as the audio is playing it now. */
  current() {
    const now = this.ctx.currentTime;
    let r = this.reg;
    for (const [t, v] of this.marks) if (t <= now) r = v;
    return r;
  }

  /** The note of the track, which runs the CLOCK behind it, stands in for the jack. */
  fed(p: string) { return p === TRANSPOSE_JACK ? this.moved.fed(this.ctx.currentTime) : null; }

  protected onParam(k: string) {
    if (k === 'range' || k === 'trans' || k === 'track') this.cv.offset.setValueAtTime(this.volts(), this.ctx.currentTime);
  }

  /** Steps in the loop: 2 to 16. */
  private length() { return clamp(Math.round(this.params.len), 2, BITS); }

  /** Chance of a bit flipping as it comes round: the knob plus 10% per volt on Change. */
  private chance() {
    this.chgIn.getFloatTimeDomainData(this.probe);
    return clamp(this.params.change + (this.probe[0] || 0) / 10, 0, 1);
  }

  /** The output voltage from audio time t: the newest 8 bits as a number from 0 to Range, moved as it is transposed. */
  private volts(t = this.ctx.currentTime) {
    return ((this.reg & 0xff) / 255) * this.params.range + this.moved.at(t);
  }

  private clock(on: boolean, t: number) {
    if (!on) {
      this.sendGate('gate', false, t);
      this.sendGate('inv', false, t);
      return;
    }
    const n = this.length();
    // The bit leaving the loop comes back in as the newest step, flipped by chance
    let bit = (this.reg >> (n - 1)) & 1;
    if (Math.random() < this.chance()) bit ^= 1;
    this.reg = ((this.reg << 1) | bit) & 0xffff;
    if (!this.unheard) this.cv.offset.setValueAtTime(this.volts(t), t);
    this.sendGate(bit ? 'gate' : 'inv', true, t);
    this.marks.push([t, this.reg]);
    if (this.marks.length > 8) this.marks.shift();
  }
}

const turing: ModuleSpec = {
  def: {
    type: 'turing', name: 'TURING', full: 'Turing machine random looper', hp: 10, color: moduleColor('turing'),
    params: [
      param('len', 'Length', 2, BITS, 8, { step: 1, fmt: v => Math.round(v) + ' steps' }),
      param('change', 'Change', 0, 1, 0.1, { fmt: v => Math.round(v * 100) + '%' }),
      param('range', 'Range', 0, 10, 2, { fmt: v => v.toFixed(2) + ' V' }),
      ...transposeParams(),
    ],
    inputs: [port('clk', 'Clk', 'gate'), port('chg', 'Change', 'cv'), transposePort()],
    outputs: [port('cv', 'CV', 'cv'), port('gate', 'Gate', 'gate'), port('inv', 'Inv', 'gate')],
  },
  doc: {
    purpose: 'Invents a repeating random melody that changes as slowly as you like.',
    about: 'A random sequence that repeats, and changes as slowly as you like. Inside is a 16-bit shift register: each clock, the bit at the end of the loop moves back to the front, so the pattern repeats every Length steps. With Change above 0, that bit is sometimes flipped on the way, so the loop mutates a little at a time. At 0 it is locked and repeats forever; at 100% every bit flips and the loop doubles, a pattern then its mirror image; around 50% it is pure random. CV reads the newest 8 bits as a voltage, and Gate and Inv give rhythms from the newest bit. The lights show the register, newest step on the left.',
    params: {
      len: 'Steps in the loop, 2 to 16.',
      change: 'Chance of the returning bit flipping, per step. 0%: locked. A few %: a melody that slowly drifts. 50%: always new. 100%: the loop inverts every time round, so it repeats every twice its Length.',
      range: 'Highest output voltage. 1 V spans one octave on a VCO: put QUANT after CV to keep the notes in a scale.',
      ...transposeDocs('CV'),
    },
    inputs: {
      clk: 'Each rise moves the register on a step. Nothing happens without a clock.',
      chg: 'Adds 10% chance of change per volt to the Change knob: a gate or an LFO here can unlock a loop for a while.',
      [TRANSPOSE_JACK]: transposeJackDoc('CV'),
    },
    outputs: {
      cv: 'The newest 8 bits as a voltage from 0 V to Range. It steps on every clock.',
      gate: 'A gate on the steps whose new bit is 1, lasting as long as the clock gate.',
      inv: 'A gate on the other steps, whose new bit is 0: the opposite rhythm.',
    },
    usage: [
      'Patch CLOCK ×2 into Clk, CV through QUANT into VCO V/Oct, and Gate into an ADSR: a melody that repeats and slowly evolves.',
      'Turn Change to 0 when you hear a phrase you like: it locks and repeats.',
      'Patch Gate and Inv into two drum voices for two interlocking rhythms.',
    ],
    tips: [
      'Put QUANT after CV and turn its Song knob to Chords, and the melody follows the chords of the song.',
      'Keep Range at 1–2 V for tunes in a narrow range; turn it up for leaps.',
      'Patch CV into a filter cutoff as well as the pitch, or use a second TURING on a slower clock for the bass.',
      'A gate from CLOCK ÷8 into Change unlocks the loop for one bar in every two.',
    ],
  },
  audio: TuringAudio,
};

export default turing;
