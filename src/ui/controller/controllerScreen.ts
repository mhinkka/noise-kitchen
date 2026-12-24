// What a MIDI controller shows of the app: words on its display, colours on its pads. It sends only what is new, and words no faster than they
// can be read, as a knob that turns has a new value many times in a frame.
import type { MidiDevice } from '../../core/midiDevices';
import type { Light } from '../../core/padLights';

/** The least time between two texts, in ms. The last one always arrives. */
const TEXT_GAP = 40;

/** When the pads are lit again after the device lit them itself, in ms: soon, and once more in case it was slower. */
const RELIGHT = [40, 200];

/** Sends each device the messages that `of` gives for it. */
export type ShowOn = (of: (device: MidiDevice) => number[][]) => void;

export class ControllerScreen {
  private words?: readonly [title: string, text: string];
  private timer?: ReturnType<typeof setTimeout>;
  private waiting = false;
  private relights: ReturnType<typeof setTimeout>[] = [];
  /** The light last sent to each pad. */
  private readonly lit = new Map<number, string>();

  constructor(private readonly send: ShowOn) {}

  /** Shows two lines on the display. */
  say(title: string, text: string) {
    this.words = [title, text];
    if (this.timer) { this.waiting = true; return; }
    this.write();
  }

  /** Lights the pads, each known by its note. */
  light(lights: ReadonlyMap<number, Light>) {
    const fresh = [...lights].filter(([n, l]) => this.lit.get(n) !== l.join());
    if (!fresh.length) return;
    for (const [n, l] of fresh) this.lit.set(n, l.join());
    this.send(d => fresh.flatMap(([n, l]) => d.padLight(n, l)));
  }

  /** The device has lit its pads itself, or is about to: after that they all count as not lit yet. */
  relight() {
    this.relights.forEach(clearTimeout);
    this.relights = RELIGHT.map(ms => setTimeout(() => this.lit.clear(), ms));
  }

  /** Tells everything again from now on, to a device that has just come. */
  renew() {
    this.lit.clear();
    if (this.words) this.say(...this.words);
  }

  /** Sends nothing more. */
  end() { this.relights.forEach(clearTimeout); clearTimeout(this.timer); this.timer = undefined; this.waiting = false; }

  private write() {
    const words = this.words;
    if (words) this.send(d => d.display(...words));
    this.waiting = false;
    this.timer = setTimeout(() => { this.timer = undefined; if (this.waiting) this.write(); }, TEXT_GAP);
  }
}
