// The metronome: a bar or two counted in before a recording, and a click on every beat while it goes on; or all the time, also while
// the song stands still, where it counts bars of its own. It goes straight to the speakers, past the tracks.
import { barAt } from '../core/bars';
import { barBeatsIn } from '../core/songTime';
import type { AudioHost } from './AudioModule';
import type { Transport } from './transport';

/** The pitch of a click, in hertz, on the first beat of a bar and on the others. */
const HIGH = 1600, LOW = 1000;
/** How long a click lasts, in seconds, and how loud it is. */
const LENGTH = 0.05, LEVEL = 0.35;
/** How far ahead clicks are scheduled while the song stands still, and how soon the first comes, in seconds. */
const AHEAD = 0.12, SOON = 0.1;

/** The metronome running by itself: when its first beat is, its speed, how long its bars are, and up to which beat it is scheduled. run: counts how often it began. */
interface Free { starts: number; bpm: number; bar: number; next: number; run: number }

/** Clicks with the transport, or alone. The engine runs it on the module clock, after the transport. */
export class Metronome {
  /** Clicks given to the audio clock, and when they sound. */
  private clicks: { osc: OscillatorNode; t: number }[] = [];
  /** The start whose count-in has been scheduled. */
  private counted?: number;
  private free?: Free;
  private runs = 0;
  private along = false;

  constructor(private readonly host: Pick<AudioHost, 'ctx' | 'speakers'>, private readonly transport: Transport) {}

  /** Whether it clicks along with the song, if that plays. */
  get clicksAlong() { return this.along; }

  /** Schedules the clicks that fall due. on: whether to click along with the song; a count-in always clicks. alone: whether to click while the song stands still. */
  advance(now: number, on: boolean, alone = false) {
    const { playing, startsAt, countIn, bpm, bars, spans } = this.transport;
    this.along = on;
    this.clicks = this.clicks.filter(c => c.t > now - LENGTH);
    if (!playing) {
      if (alone) this.runAlone(now);
      else this.hush(now);
      this.counted = undefined;
      return;
    }
    if (this.free) this.hush(this.joined() ? startsAt! - 1e-3 : now);
    if (countIn && startsAt !== undefined && startsAt !== this.counted) {
      this.counted = startsAt;
      // Counted in bars as long as the one the song starts in
      const spb = 60 / bpm, { length } = barAt(bars, this.transport.position());
      for (const { t, first } of barBeatsIn({ from: 0, to: countIn, time: startsAt - countIn * spb, spb, jump: false }, { beatsPerBar: length })) this.click(t, first);
    }
    if (on) for (const s of spans) for (const { t, first } of barBeatsIn(s, bars)) this.click(t, first);
  }

  /** Whether the song starts in time with the clicks until now, which then go on up to its start. */
  private joined(): boolean {
    const { startsAt, countIn } = this.transport, place = startsAt === undefined || countIn ? undefined : this.placeAt(startsAt);
    if (!place) return false;
    const off = Math.abs(place.beat - this.transport.beatOf(startsAt!)) % 1;
    return Math.min(off, 1 - off) < 0.01;
  }

  /** The beat at a time, counted from when it began to run by itself; undefined while it does not. */
  placeAt(time: number): { beat: number; bar: number; bpm: number; run: number } | undefined {
    const { free } = this;
    return free && { beat: (time - free.starts) * free.bpm / 60, bar: free.bar, bpm: free.bpm, run: free.run };
  }

  /** To be called before the audio context is replaced: its clicks go with it. */
  contextLost() {
    this.clicks = [];
    this.free = this.counted = undefined;
  }

  /** Clicks at the tempo and in the bars of where the playhead stands. Another tempo or bar there starts it anew. */
  private runAlone(now: number) {
    const { bpm, bars } = this.transport, bar = barAt(bars, this.transport.position()).length;
    if (this.free?.bpm !== bpm || this.free.bar !== bar) {
      this.hush(now);
      this.free = { starts: now + SOON, bpm, bar, next: 0, run: ++this.runs };
    }
    const f = this.free, spb = 60 / bpm;
    // After a hold-up, such as a tab in the background, the beats missed are left out
    const from = Math.max(f.next, (now - f.starts) / spb), to = (now + AHEAD - f.starts) / spb;
    if (to <= from) return;
    for (const { t, first } of barBeatsIn({ from, to, time: f.starts + from * spb, spb, jump: false }, { beatsPerBar: bar })) this.click(t, first);
    f.next = to;
  }

  /** Ends clicking alone, and takes back the clicks later than a time. */
  private hush(after: number) {
    for (const { osc, t } of this.clicks) if (t > after) osc.stop();
    this.clicks = [];
    this.free = undefined;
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
