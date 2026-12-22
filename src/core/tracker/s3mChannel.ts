// One channel of an S3M file, as Scream Tracker 3 plays it: effects are letters, most of which share one memory of their last value, volume and pitch
// slides come in finer kinds, and a note is cut by ^^^. Each letter is made into the effects the other channels know. Pure rules. See decision 89.
import { placeInLoop } from '../loopSound';
import { Channel } from './channel';
import { SPEED, TEMPO, type Cell, type Effect } from './module';

/** The number of a letter: A is 1. */
const letter = (c: string) => c.charCodeAt(0) - 64;
/** The letters whose value of 0 is the last one given to any of them. */
const SHARED = new Set([...'DEFIJKLQRS'].map(letter));
/** The slowest tempo a file can ask for, and the most loudness. */
const SLOWEST = 33, FULL = 64;

/** A volume slide in every tick after the first, as the effect A of MOD files counts it: up if there is no way down. */
const slideOf = (value: number) => (value & 15 ? value & 15 : value & 0xf0);
/** Whether a volume slide is a fine one, in the first tick only: up by the first half, or down by the second. */
const fineUp = (v: number) => (v & 15) === 15 && v > 15, fineDown = (v: number) => v > 0xf0 && v < 0xff;

/** A channel of an S3M file. */
export class S3mChannel extends Channel {
  private last = 0;

  protected effectsOf(cell: Cell): readonly Effect[] {
    const own = cell.effect ? this.translated(cell.effect) : [];
    if (!own.some(e => e[0] === 0x1b)) this.retrig = 0;
    return [...(cell.column ? [cell.column] : []), ...own];
  }

  /** What a letter with its value does, in the effects of MOD and XM files. */
  private translated([code, given]: Effect): readonly Effect[] {
    let value = given;
    if (SHARED.has(code)) { if (given) this.last = given; value = this.last; }
    const x = value & 15;
    switch (String.fromCharCode(code + 64)) {
      case 'A': return value && value < 255 ? [[SPEED, value]] : [];
      case 'B': return [[0xb, value]];
      case 'C': return (value >> 4) * 10 + x < 64 ? [[0xd, value]] : [];
      case 'D': return this.volumeSlide(value);
      case 'E': return [value >= 0xf0 ? [0xe2, x] : value >= 0xe0 ? [0x21, 0x20 | x] : [0x2, value]];
      case 'F': return [value >= 0xf0 ? [0xe1, x] : value >= 0xe0 ? [0x21, 0x10 | x] : [0x1, value]];
      case 'G': return [[0x3, value]];
      case 'H': this.vibratoDepth = 1; return [[0x4, value]];
      case 'I': return [[0x1d, value]];
      case 'J': return [[0x0, value]];
      case 'K': return [[0x6, this.besides(value)]];
      case 'L': return [[0x5, this.besides(value)]];
      case 'O': return [[0x9, value]];
      case 'Q': return [[0x1b, value]];
      case 'R': return [[0x7, value]];
      case 'S': return this.special(value >> 4, x);
      case 'T': return value >= SLOWEST ? [[TEMPO, value]] : [];
      case 'U': this.vibratoDepth = 0.25; return [[0x4, value]];
      case 'V': return value <= FULL ? [[0x10, value]] : [];
      case 'X': return value <= 128 ? [[0x8, value * 255 / 128]] : [];
      default: return [];
    }
  }

  private volumeSlide(value: number): readonly Effect[] {
    if (fineUp(value)) return [[0xea, value >> 4]];
    if (fineDown(value)) return [[0xeb, value & 15]];
    const by = slideOf(value), n = by & 15 || by >> 4;
    // In the first tick too, if the file says so, and always by the most there is
    return [...(this.setup.module.s3m?.fast || n === 15 ? [[by & 15 ? 0xeb : 0xea, n] as const] : []), [0xa, by]];
  }
  /** A slide besides a vibrato or a slide of pitch, which knows no fine ones. */
  private besides(value: number) { return fineUp(value) || fineDown(value) ? 0 : slideOf(value); }

  private special(what: number, x: number): readonly Effect[] {
    switch (what) {
      case 1: return [[0xe3, x]];
      case 2: return [[0xe5, x]];
      case 3: return [[0xe4, x & 7]];
      case 4: return [[0xe7, x & 7]];
      case 8: return [[0xe8, x]];
      case 0xb: return [[0xe6, x]];
      case 0xc: return x ? [[0xec, x]] : [];
      case 0xd: return x ? [[0xed, x]] : [];
      case 0xe: return [[0xee, x]];
      default: return [];
    }
  }

  protected begin(tick: number) {
    const { note, sample } = this.cell, { lost, module } = this.setup, slides = typeof note === 'number' && this.has(3, 5) && !!this.note;
    if (note === 'off' || (slides && sample !== undefined && sample - 1 !== this.sample)) {
      this.remember();
      if (sample !== undefined) this.vol = module.samples[sample - 1]?.volume ?? this.vol;
      // A slide to a note of another sample goes on with the one that sounds
      if (typeof note === 'number') this.target = this.periodOf(note); else this.stop(tick);
      return;
    }
    super.begin(tick);
    if (typeof note === 'number' && module.instruments[this.instrument]?.adlib) lost.adlib++;
  }

  /** Another sample goes on from where the last one was. */
  protected swap(tick: number, pitch: number) { this.start(tick, pitch, Math.floor(this.place)); }

  protected start(tick: number, pitch: number, skip: number) {
    const loop = this.sound?.loop;
    super.start(tick, pitch, loop && skip >= loop.to ? placeInLoop(skip, loop) : skip);
  }

  /** In its tuning, that of the sample has no part. */
  protected fineOf(value: number) { return (value - 8) * 12.5 - (this.sound?.shift ?? 0) * 100; }

  protected later(e: Effect, t: number, tick: number) {
    const [code, value] = e;
    // A cut leaves the volume as it was, for a note without an instrument after it
    if (code === 0xec) { if (t === value) this.stop(tick); }
    else if (code === 0x1b) this.strikeAgain(value, t, tick);
    else if (code === 0x1d) this.tremble(value);
    else super.later(e, t, tick);
  }
}
