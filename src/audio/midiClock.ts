// MIDI clock: tells other devices the song's tempo, so that an arpeggiator or a sequencer in one keeps time with it.
// The clock ticks on at the song's tempo while the song is stopped too, as an arpeggiator would stand still without it.
import { timeOf } from '../core/songTime';
import type { Transport } from './transport';

/** Ticks in a beat, as MIDI has it. */
const PER_BEAT = 24;
const TICK = 0xf8, START = 0xfa, CONTINUE = 0xfb, STOP = 0xfc, POSITION = 0xf2;
/** How far ahead ticks go out while the song is stopped, in seconds: a tick of the module clock and a bit, and less than the time from pressing Play to the first beat. */
const AHEAD = 0.04;
/** Slack for beats that are not quite whole. */
const EPS = 1e-6;
/** How many readings of the two clocks are compared. */
const READINGS = 40;

/** Sends a message at a time in ms on the page's clock. */
export type ClockSink = (message: number[], at: number) => void;

/** Sends the clock. The engine runs it on the module clock, after the transport. */
export class MidiClock {
  /** Where the messages go. Without one nothing is worked out. */
  private sink?: ClockSink;
  /** When the next tick is due, on the audio clock. */
  private next = 0;
  private playing = false;
  /** Whether the start of the song is still to be sent, which waits for the count-in. */
  private starting = false;
  private seen = -1;
  private readings: number[] = [];

  /** wall: the time on the page's clock, in ms. */
  constructor(private readonly transport: Pick<Transport, 'playing' | 'startsAt' | 'spans' | 'serial' | 'bpm'>, private readonly wall: () => number) {}

  /** Says where the messages go from now on, or that nobody wants them. */
  sendTo(sink: ClockSink | undefined) { this.sink = sink; }

  /** Sends what falls due. now: the time on the audio clock. */
  advance(now: number) {
    if (!this.sink) { this.playing = false; this.readings = []; return; }
    // The audio clock moves in jumps, so it reads late by some milliseconds: the least late reading of the last second counts
    this.readings = [...this.readings, this.wall() - now * 1000].slice(-READINGS);
    const { transport } = this;
    // After a hold-up, or on a new audio clock
    if (this.next < now || this.next > now + 1) { this.next = now; this.readings = this.readings.slice(-1); }
    if (transport.playing !== this.playing) {
      this.playing = transport.playing;
      this.starting = this.playing;
      if (!this.playing) this.send([STOP], this.next);
    }
    if (!this.playing) { this.run(now + AHEAD); return; }
    if (transport.serial === this.seen) return;
    this.seen = transport.serial;
    for (const s of transport.spans) {
      if (this.starting) {
        this.starting = false;
        this.run(s.time - EPS);
        const sixteenth = Math.round(s.from * 4);
        if (sixteenth) { this.send([POSITION, sixteenth & 127, (sixteenth >> 7) & 127], s.time); this.send([CONTINUE], s.time); }
        else this.send([START], s.time);
      }
      let k = Math.ceil(s.from * PER_BEAT - EPS);
      for (; k / PER_BEAT < s.to - EPS; k++) this.send([TICK], timeOf(s, k / PER_BEAT));
      this.next = timeOf(s, k / PER_BEAT);
    }
    if (this.starting) this.run(Math.min(now + AHEAD, transport.startsAt ?? now)); // counting in
  }

  /** Ticks at the song's tempo up to a time. */
  private run(until: number) {
    for (; this.next < until; this.next += 60 / this.transport.bpm / PER_BEAT) this.send([TICK], this.next);
  }

  private send(message: number[], t: number) { this.sink?.(message, t * 1000 + Math.min(...this.readings)); }
}
