// One channel of a tracker module as it plays, tick by tick: the note in it, and what the effects make of its pitch, volume and place. This is how
// ProTracker does it; xmChannel.ts has what FastTracker 2 does otherwise, and s3mChannel.ts what Scream Tracker 3 does. Pure rules. See decision 84.
import { clamp } from '../params';
import { ROOT, type Cell, type Effect, type TrackerModule, type TrackerSample, type TrackerZone } from './module';
import type { Periods } from './periods';

/** What a note is from a tick on. bend: semitones from its own pitch; vol: 0 to 1; pan: −1 to 1. */
export interface Move { tick: number; bend: number; vol: number; pan: number }
/**
 * A note heard. instrument, sample: which of the module's, from 0; end: the first tick without it, or where it is let go if it rings on; tail:
 * the first tick without any of it; skip: the share of the sample left out at its start.
 */
export interface HeardNote { channel: number; instrument: number; sample: number; pitch: number; start: number; end: number; tail: number; rings: boolean; skip: number; moves: Move[] }
/** What a song cannot hold, by how often it came. */
export interface Lost { filter: number; pan: number; invert: number; far: number; envelope: number; adlib: number }

/** How far a note bends in a song, in semitones. */
const FAR = 24;
/** Places in a wave of vibrato or tremolo. */
const WAVE = 64;

/** What R of XM files and Q of S3M files do to the volume each time, by their first half. */
const RETRIG: readonly ((v: number) => number)[] = [v => v, v => v - 1, v => v - 2, v => v - 4, v => v - 8, v => v - 16, v => v * 11 / 16, v => v / 2,
  v => v, v => v + 1, v => v + 2, v => v + 4, v => v + 8, v => v + 16, v => v * 1.5, v => v * 2];

const tidy = (x: number) => Math.round(x * 1e4) / 1e4 + 0;

/** The wave of a vibrato or tremolo: its shape (sine, falling, square), how fast it goes, how deep, and where it is. */
class Wobble {
  shape = 0;
  private speed = 0;
  private depth = 0;
  private at = 0;

  /** Follows an effect's value: a half that is 0 leaves that as it was. */
  set(value: number) { this.speed = value >> 4 || this.speed; this.depth = value & 15 || this.depth; }
  /** Starts over for a new note, unless told to go on. */
  restart() { if (!(this.shape & 4)) this.at = 0; }
  /** How far it is out now, −255 to 255, times its depth. */
  now() {
    const x = this.at / WAVE, s = this.shape & 3;
    return this.depth * (s === 0 ? 255 * Math.sin(2 * Math.PI * x) : s === 1 ? 255 * (1 - 2 * x) : x < 0.5 ? 255 : -255);
  }
  step() { this.at = (this.at + this.speed) % WAVE; }
}

/** What all channels of a module share. notes: where those heard go. */
export interface ChannelSetup { module: TrackerModule; periods: Periods; notes: HeardNote[]; lost: Lost }

/** One channel as it plays. The steps that formats differ in can be overridden (a Template method). */
export class Channel {
  /** The row its pattern loop goes back to, and how many rounds are left. */
  loopRow = 0;
  loops = 0;
  protected cell: Cell = {};
  /** The effects of the row, with their values. */
  protected effects: readonly Effect[] = [];
  protected instrument = -1;
  protected sample = -1;
  protected vol = 0;
  protected period = 0;
  protected target = 0;
  protected cents = 0;
  protected note: HeardNote | null = null;
  /** Where in its sample the note is. */
  protected place = 0;
  protected readonly vibrato = new Wobble();
  protected readonly tremolo = new Wobble();
  protected offset = 0;
  /** How deep a vibrato is against that of ProTracker. */
  protected vibratoDepth = 1;
  /** Ticks since a note was struck again by itself, and whether a tremor lets it sound now, for how many more ticks. */
  protected retrig = 0;
  protected tremor = { on: false, left: 0 };
  private slide = 0;
  private stepwise = false;

  constructor(private readonly index: number, protected readonly setup: ChannelSetup, protected pan: number) {}

  protected get sound(): TrackerSample | undefined { return this.setup.module.samples[this.sample]; }
  /** The keys the sample is for, which its notes must stay in. */
  protected zone(): Pick<TrackerZone, 'low' | 'high'> {
    return this.setup.module.instruments[this.instrument]?.zones.find(z => z.sample === this.sample && this.note && z.low <= this.note.pitch && this.note.pitch <= z.high) ?? { low: 0, high: 127 };
  }
  protected has(...codes: number[]) { return this.effects.some(e => codes.includes(e[0])); }

  /** The effects of a cell. */
  protected effectsOf(cell: Cell): readonly Effect[] { return cell.effect ? [cell.effect] : []; }

  /** Takes the cell of the next row. Returns its effects. */
  take(cell: Cell): readonly Effect[] {
    this.cell = cell;
    return this.effects = this.effectsOf(cell);
  }

  /** Starts the row taken. */
  row(tick: number) {
    if (!this.effects.some(([code, value]) => code === 0xed && value)) {
      this.begin(tick);
      for (const e of this.effects) this.first(e);
    }
  }

  /** Does what an effect does in the first tick. */
  protected first([code, value]: Effect) {
    const { amiga } = this.setup.module, { lost } = this.setup, { note } = this.cell;
    switch (code) {
      case 0x8: if (amiga) lost.pan++; else this.pan = clamp(value / 127.5 - 1, -1, 1); break;
      case 0xc: this.vol = Math.min(64, value) / 64; break;
      case 0xe0: lost.filter++; break;
      case 0xe1: this.toPeriod(this.period - value); break;
      case 0xe2: this.toPeriod(this.period + value); break;
      case 0xe3: this.stepwise = value > 0; break;
      case 0xe4: this.vibrato.shape = value; break;
      case 0xe5: this.cents = this.fineOf(value); if (typeof note === 'number') this.period = this.periodOf(note); break;
      case 0xe7: this.tremolo.shape = value; break;
      case 0xe8: if (amiga) lost.pan++; else this.pan = clamp(value / 7.5 - 1, -1, 1); break;
      case 0xea: this.vol = Math.min(1, this.vol + value / 64); break;
      case 0xeb: this.vol = Math.max(0, this.vol - value / 64); break;
      case 0xef: lost.invert++; break;
      case 0x21: if (value >> 4 === 1) this.toPeriod(this.period - (value & 15) / 4); else if (value >> 4 === 2) this.toPeriod(this.period + (value & 15) / 4); break;
    }
  }

  /** The fine tuning that E5 sets, in cents. */
  protected fineOf(value: number) { return (value > 7 ? value - 16 : value) * 12.5; }
  protected periodOf(note: number) { return this.setup.periods.of(note + (this.sound?.shift ?? 0), this.cents); }

  /** Takes over what the effects say of slides and waves, which later rows go on with. */
  protected remember() {
    for (const [code, value] of this.effects) {
      if (code === 3 && value) this.slide = value;
      if (code === 4) this.vibrato.set(value);
      if (code === 7) this.tremolo.set(value);
      if (code === 9 && value) this.offset = value * 256;
    }
  }

  /** Starts what the cell says: another sample, a note, or a slide to one. */
  protected begin(tick: number) {
    const { note, sample } = this.cell;
    const other = sample !== undefined && sample - 1 !== this.sample;
    if (sample !== undefined) {
      this.instrument = this.sample = sample - 1;
      this.vol = this.sound?.volume ?? 0;
      this.cents = this.sound?.cents ?? 0;
    }
    this.remember();
    if (typeof note !== 'number') {
      if (other && this.note) this.swap(tick, this.note.pitch);
      return;
    }
    const to = this.periodOf(note);
    if (this.has(3, 5) && this.note && !other) { this.target = to; return; }
    this.strike(tick, note, to);
  }

  /** Another sample without a note goes on at the same pitch. */
  protected swap(tick: number, pitch: number) { this.start(tick, pitch, 0); }

  /** Strikes a note, from its beginning or where the effect 9 says. */
  protected strike(tick: number, note: number, period: number) {
    this.period = period;
    this.target = 0;
    this.vibrato.restart();
    this.tremolo.restart();
    this.start(tick, note, this.has(9) ? this.offset : 0);
  }

  protected start(tick: number, pitch: number, skip: number) {
    this.stop(tick);
    const { sound } = this;
    const length = sound && (sound.loop?.to ?? sound.data.length);
    if (!sound || !length || skip >= sound.data.length || pitch < 0 || pitch > 127) return;
    this.place = skip;
    this.note = { channel: this.index, instrument: this.instrument, sample: this.sample, pitch, start: tick, end: tick, tail: tick, rings: false, skip: skip / sound.data.length, moves: [] };
  }

  /** Ends the note. What is silent to its end is left out, and so is one never heard. */
  stop(tick: number) {
    const { note: n } = this;
    this.note = null;
    if (!n) return;
    n.end = tick;
    for (let last = n.moves[n.moves.length - 1]; last && !last.vol; last = n.moves[n.moves.length - 1]) { n.end = last.tick; n.moves.pop(); }
    n.tail = n.end;
    this.keep(n);
  }

  /** Hands on a note that is over, if anything of it was heard. */
  protected keep(n: HeardNote) { if (n.moves.length && n.end > n.start) this.setup.notes.push(n); }

  /** Does what the effects do in a tick after the first of a row. again: the row is held up, and this is its first tick once more. */
  tick(t: number, tick: number, again: boolean) {
    if (again) return;
    for (const e of this.effects) this.later(e, t, tick);
  }

  /** What an effect does in tick t of a row. */
  protected later([code, value]: Effect, t: number, tick: number) {
    const up = value >> 4, down = value & 15;
    if (t > 0) switch (code) {
      case 0x1: this.toPeriod(this.period - value); break;
      case 0x2: this.toPeriod(this.period + value); break;
      case 0x3: case 0x5: this.glide(); break;
      case 0x4: case 0x6: this.vibrato.step(); break;
      case 0x7: this.tremolo.step(); break;
      case 0xec: if (t === value) this.vol = 0; break;
      case 0xed: if (t === value) this.begin(tick); break;
    } else if (code === 0xec && !value) this.vol = 0;
    if (t > 0 && (code === 0xa || code === 0x5 || code === 0x6)) this.vol = clamp(this.vol + (up || -down) / 64, 0, 1);
    if (code === 0xe9 && value && t % value === 0 && (t > 0 || this.cell.note === undefined) && this.note) this.start(tick, this.note.pitch, 0);
  }

  /** Strikes the note again every so many ticks, louder or softer. To be called in each tick that counts. */
  protected strikeAgain(value: number, t: number, tick: number) {
    if (!(value & 15) || ++this.retrig < (value & 15)) return;
    this.retrig = 0;
    if (t === 0 && this.cell.note !== undefined) return; // struck just now
    this.vol = clamp(RETRIG[value >> 4](this.vol * 64) / 64, 0, 1);
    if (this.note) this.start(tick, this.note.pitch, 0);
  }

  /** Lets the note sound for some ticks and not for others. To be called in each tick that counts. */
  protected tremble(value: number) {
    if (--this.tremor.left < 0) this.tremor = this.tremor.on ? { on: false, left: value & 15 } : { on: true, left: value >> 4 };
  }

  protected toPeriod(p: number) {
    const { low, high } = this.setup.periods;
    if (this.period) this.period = clamp(p, Math.min(low, this.period), Math.max(high, this.period));
  }

  /** Slides on towards the note asked for. */
  private glide() {
    if (!this.target || !this.period) return;
    const by = this.target - this.period;
    this.period += clamp(by, -this.slide, this.slide);
    if (this.period === this.target) this.target = 0;
  }

  /** Which of the three pitches of an arpeggio sounds in a tick: that of the note, the first or the second above it. */
  protected arpeggioAt(t: number, _speed: number) { return t % 3; }
  /** How far the pitch is moved besides, in periods. Asked once in each tick of a note. */
  protected sway() { return 0; }
  /** What is heard of the note's volume. Asked once in each tick of a note; undefined once the note has died away. */
  protected heardVol(vol: number, _tick: number): number | undefined { return vol; }

  /** Notes what the note is in this tick, and moves on in its sample. speed: how many ticks a row has. */
  hear(t: number, tick: number, secs: number, speed: number) {
    const { note, sound } = this, { periods, lost } = this.setup;
    if (!note || !sound) return;
    if (!sound.loop && this.place >= sound.data.length) { this.stop(tick); return; }
    let { period, vol } = this;
    if (this.stepwise && this.has(3, 5)) { const shift = sound.shift ?? 0; period = periods.of(ROOT + shift + Math.round(periods.semis(period) - shift - this.cents / 100), this.cents); }
    if (t > 0 && this.has(4, 6)) period += this.vibratoDepth * this.vibrato.now() / 128;
    if (t > 0 && this.has(7)) vol = clamp(vol + this.tremolo.now() / 64 / 64, 0, 1);
    if (this.has(0x1d) && !this.tremor.on) vol = 0;
    const heard = this.heardVol(vol, tick);
    if (heard === undefined) { this.stop(tick); return; }
    let semis = periods.semis(period + this.sway()) - (sound.shift ?? 0);
    const chord = this.effects.find(e => e[0] === 0)?.[1];
    if (chord) semis += [0, chord >> 4, chord & 15][this.arpeggioAt(t, speed)];
    let bend = semis - (note.pitch - ROOT) - sound.cents / 100;
    if (Math.abs(bend) > FAR) {
      // Further than a note bends: another one, from where the sample is
      const { low, high } = this.zone(), pitch = clamp(note.pitch + Math.round(bend), low, high), at = this.place;
      if (pitch !== note.pitch) {
        if (tick > note.start) lost.far++;
        this.start(tick, pitch, sound.loop ? Math.min(at, sound.loop.from) : Math.min(at, sound.data.length - 1));
      }
      bend = clamp(semis - (pitch - ROOT) - sound.cents / 100, -FAR, FAR);
    }
    const now: Move = { tick, bend: tidy(bend), vol: tidy(heard), pan: tidy(this.pan) }, moves = this.note?.moves, was = moves?.[moves.length - 1];
    if (!was || was.bend !== now.bend || was.vol !== now.vol || was.pan !== now.pan) moves?.push(now);
    this.place += secs * sound.rate * 2 ** ((semis - (sound.root ?? ROOT) + ROOT) / 12);
  }
}
