// The metronome: a bar counted in before a recording, and a click on every beat while it goes on. It goes
// straight to the speakers, past the tracks.
import { barBeatsIn } from '../core/songTime';
import type { AudioHost } from './AudioModule';
import type { Transport } from './transport';

/** The pitch of a click, in hertz, on the first beat of a bar and on the others. */
const HIGH = 1600, LOW = 1000;
/** How long a click lasts, in seconds, and how loud it is. */
const LENGTH = 0.05, LEVEL = 0.35;

/** Clicks with the transport. The engine runs it on the module clock, after the transport. */
export class Metronome {
  /** Clicks given to the audio clock, and when they sound. */
  private clicks: { osc: OscillatorNode; t: number }[] = [];
  /** The start whose count-in has been scheduled. */
  private counted?: number;

  constructor(private readonly host: Pick<AudioHost, 'ctx' | 'speakers'>, private readonly transport: Transport) {}

  /** Schedules the clicks that fall due. on: whether to click along with the song; a count-in always clicks. */
  advance(now: number, on: boolean) {
    const { playing, startsAt, countIn, bpm, beatsPerBar, spans } = this.transport;
    this.clicks = this.clicks.filter(c => c.t > now - LENGTH);
    if (!playing) { this.hush(now); return; }
    if (countIn && startsAt !== undefined && startsAt !== this.counted) {
      this.counted = startsAt;
      for (let i = 0; i < countIn; i++) this.click(startsAt - (countIn - i) * 60 / bpm, i % beatsPerBar === 0);
    }
    if (on) for (const s of spans) for (const { t, first } of barBeatsIn(s, beatsPerBar)) this.click(t, first);
  }

  /** Takes back the clicks that have not sounded yet. */
  private hush(now: number) {
    for (const { osc, t } of this.clicks) if (t > now) osc.stop();
    this.clicks = [];
    this.counted = undefined;
  }

  private click(t: number, high: boolean) {
    const { ctx, speakers } = this.host;
    const osc = new OscillatorNode(ctx, { frequency: high ? HIGH : LOW }), amp = new GainNode(ctx, { gain: 0 });
    amp.gain.setValueAtTime(LEVEL, t);
    amp.gain.exponentialRampToValueAtTime(0.001, t + LENGTH);
    osc.connect(amp).connect(speakers);
    osc.onended = () => amp.disconnect();
    osc.start(t);
    osc.stop(t + LENGTH);
    this.clicks.push({ osc, t });
  }
}
