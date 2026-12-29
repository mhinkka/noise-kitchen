// GATE: sends gates on later, or longer or shorter than they came.
import { type AudioHost, AudioModule } from '../audio/AudioModule';
import { GateShaper, type GateSettings } from '../audio/gateShaper';
import { SwitchTimeline } from '../audio/switchRouting';
import { moduleColor } from '../core/moduleGroups';
import { param, port, sec } from '../core/params';
import type { ModuleSpec } from '../core/types';

/** What decides the length, in the order of the mode knob (see KEEP, SET and ADD in audio/gateShaper.ts). */
export const MODES = ['Keep', 'Set', 'Add'];

/** How far ahead edges are sent, in seconds: more than the time between two ticks of the module clock, even when the page is busy. */
const AHEAD = 0.1;
/** How long End is high, in seconds. */
const PULSE = 0.005;
/** The Delay at which there is none: its knob cannot go to 0, as its travel is even in steps of doubling. */
const NO_DELAY = 0.001;

/** Gate delay and length audio. Public so the panel can show whether the gate is up. */
export class GateAudio extends AudioModule {
  private readonly shaper = new GateShaper();
  private readonly shown = new SwitchTimeline(0);
  /** When the last edge sent is, on the audio clock. */
  private sent = 0;

  constructor(host: AudioHost, id: string, params: Record<string, number>) {
    super(host, id, params);
    this.gateOutput('out');
    this.gateOutput('end');
    this.countInput('gate', (on, t) => {
      if (on) this.shaper.rise(t, this.settings(), this.unheard); else this.shaper.fall(t, this.settings());
      this.send(this.ctx.currentTime);
    });
  }

  /** 1 while the gate sent is up. */
  level() { return this.shown.at(this.ctx.currentTime); }

  tick(now: number) { this.send(now); }

  private settings(): GateSettings {
    const { delay, length, mode } = this.params;
    return { delay: delay <= NO_DELAY ? 0 : delay, length, mode };
  }

  /** Sends what is due soon. */
  private send(now: number) {
    for (const { t, on, quiet } of this.shaper.take(now + AHEAD)) {
      if (quiet) { this.quietly(true, () => this.sendGate('out', true, t)); continue; }
      // A new gate may rise before an end that was sent ahead: that end is taken back
      if (on && t < this.sent) this.dropGate('out', t);
      this.sendGate('out', on, t);
      this.shown.set(on ? 1 : 0, t);
      this.sent = t;
      if (!on) { this.sendGate('end', true, t); this.sendGate('end', false, t + PULSE); }
    }
  }
}

const gate: ModuleSpec = {
  def: {
    type: 'gate', name: 'GATE', full: 'Gate delay and length', hp: 8, color: moduleColor('gate'), poly: true,
    params: [
      param('delay', 'Delay', NO_DELAY, 4, NO_DELAY, { exp: true, fmt: v => (v <= NO_DELAY * 1.01 ? 'None' : sec(v)) }),
      param('length', 'Length', 0.005, 8, 0.25, { exp: true, fmt: sec }),
      param('mode', 'Mode', 0, 2, 1, { step: 1, fmt: v => MODES[Math.round(v)] ?? '' }),
    ],
    inputs: [port('gate', 'Gate', 'gate')],
    outputs: [port('out', 'Out', 'gate'), port('end', 'End', 'gate')],
  },
  doc: {
    purpose: 'Delays a gate, or makes it longer or shorter.',
    about: 'A gate says when a note starts and how long it is held. GATE sends each one on with another time or length: a short trigger becomes a held note, a long key a short stab, and a delayed one an answer after the first. Its buttons say what makes the length. It works on every voice of a chord, each with its own timing.',
    params: {
      delay: 'How long after the gate comes the one it sends, up to 4 seconds.',
      length: 'How long the gate is in Set mode, or how much longer in Add mode. Keep does not use it.',
      mode: 'What makes the length: Keep, Set or Add.',
    },
    inputs: { gate: 'The gate or trigger to change, such as KEYS Gate or a clock.' },
    outputs: {
      out: 'The new gate. A gate that comes while the last one is still up starts the note again.',
      end: 'A short trigger as Out ends. Patch it into the next GATE, or an envelope, to make things happen one after another.',
    },
    usage: [
      'An answer: patch KEYS Gate into the ADSR of one voice, and through GATE with a Delay of 300 ms into the ADSR of another.',
      'Hold drum triggers: patch a TRIGS output into Gate in Set mode, and Out into an ADSR, so a short trigger opens it for as long as Length says.',
      'Strum a chord: see SPLIT, with a GATE for each voice.',
    ],
    tips: [
      'For a melody that needs a longer tail, use Add rather than a long Release: the sound then stays at the Sustain level.',
      'A wave or another voltage that is not a gate works too, but is noticed up to 25 ms late, so give it at least that much Delay for exact time.',
    ],
    extra: { mode: { label: 'Mode buttons', text: 'Choose what makes the length: Keep, Set or Add.' } },
  },
  audio: GateAudio,
};

export default gate;
