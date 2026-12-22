// Goes through a tracker module as a tracker plays it, tick by tick, without a sound, and notes what is heard: which notes, and how their pitch,
// volume and place move. No effect is translated by itself, so any mix of them comes out as it sounds. Pure rules. See decision 84.
import { clamp } from '../params';
import { ROOT, ROOT_PERIOD, type Cell, type TrackerModule, type TrackerSample } from './module';

/** What a note is from a tick on. bend: semitones from its own pitch; vol: 0 to 1; pan: −1 to 1. */
export interface Move { tick: number; bend: number; vol: number; pan: number }
/** A note heard. sample: which of the module's, from 0; end: the first tick without it; skip: the share of the sample left out at its start. */
export interface HeardNote { channel: number; sample: number; pitch: number; start: number; end: number; skip: number; moves: Move[] }
/** A row played. ticks: how many it lasted; rows: how many rows of time that is, more than one where it was held up; secs: the time it took. order: its place in the list. */
export interface HeardRow { tick: number; ticks: number; rows: number; secs: number; order: number; pattern: number }
/** What a song cannot hold, by how often it came. */
export interface Lost { filter: number; pan: number; invert: number; far: number }
/** All that is heard. again: the row the song goes back to at its end, to go on for ever; cut: it was too long to follow to its end. */
export interface Heard { rows: HeardRow[]; notes: HeardNote[]; ticks: number; again?: number; cut: boolean; lost: Lost }

/** The most that is followed, for files that go in circles: seconds, rows and notes. */
const MOST_SECS = 3600, MOST_ROWS = 60_000, MOST_NOTES = 50_000;
/** How far the Amiga's pitches go, as periods, and those of other trackers. */
const AMIGA_PERIODS = [113, 856], WIDE_PERIODS = [14, 6848];
/** How far a note bends in a song, in semitones. */
const FAR = 24;
/** Places in a wave of vibrato or tremolo. */
const WAVE = 64;

const periodOf = (note: number, cents: number) => ROOT_PERIOD * 2 ** ((ROOT - note) / 12 - cents / 1200);
const semisOf = (period: number) => 12 * Math.log2(ROOT_PERIOD / period);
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

/** One channel as it plays. */
class Channel {
  /** The row its pattern loop goes back to, and how many rounds are left. */
  loopRow = 0;
  loops = 0;
  private cell: Cell = {};
  private sample = -1;
  private vol = 0;
  private period = 0;
  private target = 0;
  private slide = 0;
  private stepwise = false;
  private offset = 0;
  private cents = 0;
  private readonly vibrato = new Wobble();
  private readonly tremolo = new Wobble();
  private note: HeardNote | null = null;
  /** Where in its sample the note is. */
  private place = 0;

  constructor(private readonly index: number, private readonly m: TrackerModule, private readonly periods: readonly number[], private pan: number,
    private readonly out: HeardNote[], private readonly lost: Lost) {}

  private get sound(): TrackerSample | undefined { return this.m.samples[this.sample]; }

  /** Starts a row. */
  row(cell: Cell, tick: number) {
    this.cell = cell;
    const [code, value] = cell.effect ?? [0, 0];
    if (code !== 0xed || !value) this.begin(tick);
    switch (code) {
      case 0x8: if (this.m.amiga) this.lost.pan++; else this.pan = clamp(value / 127.5 - 1, -1, 1); break;
      case 0xc: this.vol = Math.min(64, value) / 64; break;
      case 0xe0: this.lost.filter++; break;
      case 0xe1: this.toPeriod(this.period - value); break;
      case 0xe2: this.toPeriod(this.period + value); break;
      case 0xe3: this.stepwise = value > 0; break;
      case 0xe4: this.vibrato.shape = value; break;
      case 0xe5: this.cents = (value > 7 ? value - 16 : value) * 12.5; if (cell.note !== undefined) this.period = periodOf(cell.note, this.cents); break;
      case 0xe7: this.tremolo.shape = value; break;
      case 0xe8: if (this.m.amiga) this.lost.pan++; else this.pan = clamp(value / 7.5 - 1, -1, 1); break;
      case 0xea: this.vol = Math.min(1, this.vol + value / 64); break;
      case 0xeb: this.vol = Math.max(0, this.vol - value / 64); break;
      case 0xef: this.lost.invert++; break;
    }
  }

  /** Starts what the cell says: another sample, a note, or a slide to one. */
  private begin(tick: number) {
    const { note, sample, effect: [code, value] = [0, 0] } = this.cell;
    const other = sample !== undefined && sample - 1 !== this.sample;
    if (sample !== undefined) {
      this.sample = sample - 1;
      this.vol = this.sound?.volume ?? 0;
      this.cents = this.sound?.cents ?? 0;
    }
    if (code === 3 && value) this.slide = value;
    if (code === 4) this.vibrato.set(value);
    if (code === 7) this.tremolo.set(value);
    if (code === 9 && value) this.offset = value * 256;
    if (note === undefined) {
      // Another sample without a note goes on at the same pitch
      if (other && this.note) this.start(tick, this.note.pitch, 0);
      return;
    }
    const to = periodOf(note, this.cents);
    if ((code === 3 || code === 5) && this.note && !other) { this.target = to; return; }
    this.period = to;
    this.target = 0;
    this.vibrato.restart();
    this.tremolo.restart();
    this.start(tick, note, code === 9 ? this.offset : 0);
  }

  private start(tick: number, pitch: number, skip: number) {
    this.stop(tick);
    const { sound } = this;
    const length = sound && (sound.loop?.to ?? sound.data.length);
    if (!sound || !length || skip >= sound.data.length || pitch < 0 || pitch > 127) return;
    this.place = skip;
    this.note = { channel: this.index, sample: this.sample, pitch, start: tick, end: tick, skip: skip / sound.data.length, moves: [] };
  }

  /** Ends the note. What is silent to its end is left out, and so is one never heard. */
  stop(tick: number) {
    const { note: n } = this;
    this.note = null;
    if (!n) return;
    n.end = tick;
    const last = n.moves[n.moves.length - 1];
    if (last && !last.vol) { n.end = last.tick; n.moves.pop(); }
    if (n.moves.length && n.end > n.start) this.out.push(n);
  }

  /** Does what the effect does in a tick after the first of a row. again: the row is held up, and this is its first tick once more. */
  tick(t: number, tick: number, again: boolean) {
    const [code, value] = this.cell.effect ?? [0, 0], up = value >> 4, down = value & 15;
    if (again) return;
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

  private toPeriod(p: number) { if (this.period) this.period = clamp(p, Math.min(this.periods[0], this.period), Math.max(this.periods[1], this.period)); }

  /** Slides on towards the note asked for. */
  private glide() {
    if (!this.target || !this.period) return;
    const by = this.target - this.period;
    this.period += clamp(by, -this.slide, this.slide);
    if (this.period === this.target) this.target = 0;
  }

  /** Notes what the note is in this tick, and moves on in its sample. */
  hear(t: number, tick: number, secs: number) {
    const { note, sound } = this;
    if (!note || !sound) return;
    const [code, value] = this.cell.effect ?? [0, 0];
    if (!sound.loop && this.place >= sound.data.length) { this.stop(tick); return; }
    let { period, vol } = this;
    if (this.stepwise && (code === 3 || code === 5)) period = periodOf(ROOT + Math.round(semisOf(period) - this.cents / 100), this.cents);
    if (t > 0 && (code === 4 || code === 6)) period += this.vibrato.now() / 128;
    if (t > 0 && code === 7) vol = clamp(vol + this.tremolo.now() / 64 / 64, 0, 1);
    let semis = semisOf(Math.max(1, period));
    if (!code && value) semis += [0, value >> 4, value & 15][t % 3];
    let bend = semis - (note.pitch - ROOT) - sound.cents / 100;
    if (Math.abs(bend) > FAR) {
      // Further than a note bends: another one, from where the sample is
      const pitch = clamp(note.pitch + Math.round(bend), 0, 127), at = this.place;
      if (tick > note.start) this.lost.far++;
      this.start(tick, pitch, sound.loop ? Math.min(at, sound.loop.from) : Math.min(at, sound.data.length - 1));
      bend = clamp(semis - (pitch - ROOT) - sound.cents / 100, -FAR, FAR);
    }
    const now: Move = { tick, bend: tidy(bend), vol: tidy(vol), pan: tidy(this.pan) }, moves = this.note?.moves, was = moves?.[moves.length - 1];
    if (!was || was.bend !== now.bend || was.vol !== now.vol || was.pan !== now.pan) moves?.push(now);
    this.place += secs * sound.rate * 2 ** (semis / 12);
  }
}

/** Plays a module through once. width: how far apart its channels are to begin with, where 1 is hard left and right, as on the Amiga. */
export function playThrough(m: TrackerModule, width: number): Heard {
  const lost: Lost = { filter: 0, pan: 0, invert: 0, far: 0 }, notes: HeardNote[] = [], rows: HeardRow[] = [];
  // Files that keep to the Amiga's three octaves slide no further than they did there
  const inside = m.amiga && m.patterns.every(p => p.every(r => r.every(c => c.note === undefined || (c.note >= 48 && c.note <= 83))));
  const channels = Array.from({ length: m.channels }, (_, i) =>
    new Channel(i, m, inside ? AMIGA_PERIODS : WIDE_PERIODS, ([1, 2].includes(i % 4) ? 1 : -1) * (m.channels > 1 ? width : 0), notes, lost));
  let { speed, tempo } = m, order = 0, row = 0, tick = 0, time = 0, again: number | undefined, cut = false;
  /** The rows played, by their place, and which of all rows each was. */
  const been = new Map<number, number>(), key = (o: number, r: number) => o * 256 + r;
  while (order < m.orders.length) {
    const pattern = m.patterns[m.orders[order]];
    if (!pattern) { order++; row = 0; continue; }
    again = been.get(key(order, row));
    if (again !== undefined) break;
    if (time > MOST_SECS || rows.length >= MOST_ROWS || notes.length >= MOST_NOTES) { cut = true; break; }
    been.set(key(order, row), rows.length);
    const cells = pattern[row];
    let jump: number | undefined, to: number | undefined, back: number | undefined, held = 0, over = false;
    cells.forEach((cell, i) => {
      const [code, value] = cell.effect ?? [0, 0], c = channels[i];
      if (code === 0xb) { jump = value; to ??= 0; }
      else if (code === 0xd) { to = (value >> 4) * 10 + (value & 15); if (to >= 64) to = 0; }
      else if (code === 0xf) { if (!value) over = true; else if (value < 32) speed = value; else tempo = value; }
      else if (code === 0xee) held = value;
      else if (code === 0xe6) {
        if (!value) c.loopRow = row;
        else if (!c.loops) { c.loops = value; back = c.loopRow; }
        else if (--c.loops) back = c.loopRow;
      }
    });
    const secs = 2.5 / tempo, ticks = speed * (held + 1);
    rows.push({ tick, ticks, rows: held + 1, secs: ticks * secs, order, pattern: m.orders[order] });
    for (let i = 0; i < ticks; i++, tick++) for (const [k, c] of channels.entries()) {
      const t = i % speed;
      if (!i) c.row(cells[k], tick);
      c.tick(t, tick, i > 0 && t === 0);
      c.hear(t, tick, secs);
    }
    time += ticks * secs;
    if (over) break;
    if (back !== undefined) {
      for (let r = back; r <= row; r++) been.delete(key(order, r));
      row = back;
    } else if (jump !== undefined || to !== undefined) {
      order = jump ?? order + 1;
      row = to ?? 0;
      for (const c of channels) { c.loopRow = 0; c.loops = 0; }
    } else if (++row >= pattern.length) {
      order++;
      row = 0;
      for (const c of channels) c.loopRow = 0;
    }
  }
  for (const c of channels) c.stop(tick);
  return { rows, notes: notes.sort((a, b) => a.start - b.start || a.channel - b.channel), ticks: tick, cut, lost, ...(again === undefined ? {} : { again }) };
}
