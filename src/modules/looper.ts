// LOOPER: records a phrase and plays it round, with overdubs on top. Its length is set by the
// recording, not by a delay time.
import type { AudioHost } from '../audio/AudioModule';
import { DspModule } from '../audio/DspModule';
import { LooperDsp, type LoopState } from '../audio/looperDsp';
import { param, port } from '../core/params';
import type { ModuleSpec } from '../core/types';
import { moduleColor } from '../core/moduleGroups';

const SETTINGS = ['level', 'dry', 'fade'];
/** Input jacks, in the processor's channel order. */
const INPUTS = ['l', 'r', 'rec', 'stop', 'clr', 'clk'];
type Button = 'recN' | 'stopN' | 'clearN';

/** Looper audio. Public so the panel can press its buttons and show where the loop is. */
export class LooperAudio extends DspModule {
  /** The processor's last report. */
  status = { state: 'empty' as LoopState, pos: 0, len: 0, queued: '', at: 0 };
  private presses: Record<Button, number> = { recN: 0, stopN: 0, clearN: 0 };

  constructor(host: AudioHost, id: string, params: Record<string, number>) {
    super(host, id, params, LooperDsp, 'looper', INPUTS.length, SETTINGS);
    INPUTS.forEach((p, i) => this.input(p).connect(this.dspIn, 0, i));
    this.dspOut.connect(this.output('outl', this.gain(1)), 0);
    this.dspOut.connect(this.output('outr', this.gain(1)), 1);
  }

  /** Presses one of the panel's buttons. */
  press(b: Button) {
    this.host.resume();
    this.presses[b]++;
    this.setDsp({ [b]: this.presses[b] });
  }

  /** The loop position now, in seconds, estimated between the processor's reports. */
  position() {
    const s = this.status;
    if (s.state !== 'play' && s.state !== 'dub') return s.state === 'rec' ? s.len + (this.ctx.currentTime - s.at) : s.pos;
    return s.len ? (s.pos + this.ctx.currentTime - s.at) % s.len : 0;
  }

  protected onDspMessage(m: object) { Object.assign(this.status, m, { at: this.ctx.currentTime }); }

  protected onPatched(port: string, on: boolean) {
    if (port === 'r') this.setDsp({ rOn: on ? 1 : 0 });
    if (port === 'clk') this.setDsp({ clkOn: on ? 1 : 0 });
  }

  protected onDspReady() { this.setDsp({ rOn: this.isPatched('r') ? 1 : 0, clkOn: this.isPatched('clk') ? 1 : 0 }); }
}

const looper: ModuleSpec = {
  def: {
    type: 'looper', name: 'LOOPER', full: 'Phrase looper', hp: 10, color: moduleColor('looper'),
    params: [
      param('level', 'Loop', 0, 1.5, 1),
      param('dry', 'Dry', 0, 1, 1),
      param('fade', 'Fade', 0, 1, 1, { fmt: v => (v > 0.995 ? 'keep' : Math.round(v * 100) + '%') }),
    ],
    inputs: [port('l', 'L', 'audio'), port('r', 'R', 'audio'), port('rec', 'Rec', 'gate'), port('stop', 'Stop', 'gate'), port('clr', 'Clear', 'gate'), port('clk', 'Clock', 'gate')],
    outputs: [port('outl', 'L', 'audio'), port('outr', 'R', 'audio')],
  },
  doc: {
    purpose: 'Records a phrase and plays it back in a loop, with overdubs.',
    about: 'A phrase looper, like a looper pedal. Press Rec, play something, and press it again: what you played repeats from then on, and its length is exactly how long you recorded, up to a minute. Press Rec again to overdub more on top, and again to stop adding. Unlike DDL-2’s Loop, the length comes from your recording, not a delay time. Patch a CLOCK into Clock and every press waits for the next beat, so loops come out exactly in time.',
    params: {
      level: 'Level of the loop in the output.',
      dry: 'Level of the input passed straight through. Keep it up to hear yourself while recording; turn it down if the input also reaches the speakers another way.',
      fade: 'How much of the loop survives each overdub pass. At “keep” nothing fades; lower, older layers die away as you add new ones, for an evolving loop.',
    },
    inputs: {
      l: 'Left (or mono) input: the sound to record.',
      r: 'Right input. With nothing patched, the left input is recorded on both sides.',
      rec: 'A trigger here does what the Rec button does: record, close the loop, overdub, stop overdubbing.',
      stop: 'A trigger here stops the loop and rewinds it, or plays it again from the start.',
      clr: 'A trigger here erases the loop.',
      clk: 'Clock. While patched, Rec and Stop (from the buttons or the inputs) wait for the next pulse here, so the loop starts and ends on the beat. Patch the same CLOCK output that runs your sequencer.',
    },
    outputs: {
      outl: 'Left output: the dry input plus the loop.',
      outr: 'Right output.',
    },
    usage: [
      'Put LOOPER between a voice and AUDIO: VCA Out into L, and L and R outputs into AUDIO.',
      'Press Rec, play a phrase, then press Rec again to close the loop. It plays round at once.',
      'Press Rec to overdub another part on top, and Rec again to stop overdubbing. Stop rewinds; Clear starts over.',
    ],
    tips: [
      'For loops that land on the beat, patch the clock that drives your sequencer into Clock: presses then wait for the next pulse.',
      'Turn Fade below “keep” and leave it overdubbing: old layers fade as new ones come in, like tape echo with a very long tape.',
      'Turn Loop above 1 to bring a quiet recording up.',
    ],
  },
  audio: LooperAudio,
};

export default looper;
