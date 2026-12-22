// One channel of an XM file, as FastTracker 2 plays it: instruments with envelopes and a vibrato of their own, keys that are let go, a volume column,
// more effects, and values of 0 that mean the last one. What MULTI can do as it plays, which is the envelopes and the fade after them, is not
// written into the notes; only how long it goes on is worked out. Pure rules. See decision 87.
import { envelopeAfter, envelopeEnd, envelopeValue } from '../envelope';
import { placeInLoop } from '../loopSound';
import { clamp } from '../params';
import { Channel, type Move } from './channel';
import type { Cell, Effect, TrackerInstrument } from './module';
import { TOO_HIGH } from './periods';

/** The effect that a volume column has and the effect column does not: how fast the vibrato goes. */
export const VIBRATO_SPEED = 0x100;
/** Effects whose value of 0 is the last one, by what they share that with. */
const MEMORY: Readonly<Record<number, string>> = {
  0x1: 'up', 0x2: 'down', 0x5: 'vol', 0x6: 'vol', 0xa: 'vol', 0xe1: 'fine up', 0xe2: 'fine down', 0xea: 'louder', 0xeb: 'softer', 0x11: 'global', 0x19: 'pan', 0x1d: 'tremor',
};
/** What R does to the volume each time, by its first half. */
const RETRIG: readonly ((v: number) => number)[] = [v => v, v => v - 1, v => v - 2, v => v - 4, v => v - 8, v => v - 16, v => v * 11 / 16, v => v / 2,
  v => v, v => v + 1, v => v + 2, v => v + 4, v => v + 8, v => v + 16, v => v * 1.5, v => v * 2];
/** How different an envelope must be from its start for starting it over to be heard. */
const HEARD = 0.05;

/** A channel of an XM file. */
export class XmChannel extends Channel {
  private readonly memory = new Map<string, number>();
  /** The key has been let go, and since when for the note at hand, if its envelope makes it ring on. */
  private off = false;
  private letGo?: number;
  /** Where the volume envelope is, in ticks, and where it would be were the key still held. */
  private at = 0;
  private held = 0;
  /** What is left of the fade after the key is let go, from 1 to 0. */
  private left = 1;
  /** How loud the note is after it was let go against how loud it would be, by tick. */
  private rest: number[] = [];
  /** The vibrato of the instrument: where in its wave it is, and how much of it is there yet. */
  private swayAt = 0;
  private swayed = 0;
  private retrig = 0;
  private tremor = { on: false, left: 0 };

  private get plays(): TrackerInstrument | undefined { return this.setup.module.instruments[this.note?.instrument ?? this.instrument]; }

  protected effectsOf(cell: Cell): readonly Effect[] {
    return [...(cell.column ? [cell.column] : []), ...(cell.effect ? [this.recall(cell.effect)] : [])];
  }

  /** An effect with the last value, if it has none. */
  private recall([code, value]: Effect): Effect {
    const last = (key: string, v: number) => { if (v) this.memory.set(key, v); return v || (this.memory.get(key) ?? 0); };
    if (code === 0x1b) return [code, (last('retrig volume', value >> 4) << 4) | last('retrig', value & 15)];
    if (code === 0x21) return [code, (value & 0xf0) | last(`extra ${value >> 4}`, value & 15)];
    const key = MEMORY[code];
    return key ? [code, last(key, value)] : [code, value];
  }

  protected begin(tick: number) {
    const { sample: number } = this.cell, { module, periods } = this.setup, delayed = this.effects.some(([c, v]) => c === 0xed && v);
    // A delayed row without a note strikes the last one again
    const note = this.cell.note ?? (delayed ? this.note?.pitch : undefined);
    if (number !== undefined) this.instrument = number - 1;
    this.remember();
    for (const [code, value] of this.effects) if (code === VIBRATO_SPEED) this.vibrato.set(value << 4);
    if (this.effects.some(([c, v]) => c === 0x14 && !v)) { this.release(tick); if (number) this.reset(); }
    else if (note === 'off') { this.release(tick); if (number) this.reset(); }
    else if (note === undefined || this.has(3, 5)) {
      if (note !== undefined && this.sound) this.target = this.periodOf(note);
      if (number) { this.reset(); this.again(tick); }
    } else {
      const zone = module.instruments[this.instrument]?.zones.find(z => note >= z.low && note <= z.high);
      this.stop(tick);
      this.sample = zone?.sample ?? -1;
      this.cents = this.sound?.cents ?? 0;
      if (number) { this.reset(); this.fresh(); }
      if (this.sound && note + (this.sound.shift ?? 0) < TOO_HIGH) this.strike(tick, note, periods.of(note + (this.sound.shift ?? 0), this.cents));
    }
    if (delayed) for (const e of this.effects) this.first(e);
  }

  /** Volume and place are those of the sample again. */
  private reset() {
    if (!this.sound) return;
    this.vol = this.sound.volume;
    this.pan = this.sound.pan ?? 0;
  }

  /** The instrument starts over: its envelopes, its vibrato and the key held. */
  private fresh() {
    const v = this.setup.module.instruments[this.instrument]?.vibrato;
    this.off = false;
    this.left = 1;
    this.swayAt = 0;
    this.swayed = v?.sweep ? 0 : 1;
    this.retrig = 0;
    this.tremor = { on: false, left: 0 };
  }

  /** An instrument named without a note: the sound goes on, but its envelope starts over. MULTI does that with a new note only. */
  private again(tick: number) {
    const env = this.plays?.vol, { note, sound } = this, was = this.off;
    this.fresh();
    if (!note || !sound || !env || !(was || Math.abs(envelopeValue(env, this.at) - envelopeValue(env, 0)) > HEARD)) return;
    this.start(tick, note.pitch, Math.min(sound.data.length - 1, sound.loop ? placeInLoop(Math.floor(this.place), sound.loop) : Math.floor(this.place)));
  }

  /** The key is let go. Without an envelope that is silence. */
  private release(tick: number) {
    const env = this.plays?.vol;
    if (!env) this.vol = 0;
    else if (!this.off && this.note) { this.letGo = tick; this.held = this.at; this.rest = []; }
    this.off = true;
  }

  protected start(tick: number, pitch: number, skip: number) {
    super.start(tick, pitch, skip);
    this.at = 0;
    this.letGo = undefined;
  }

  protected first(e: Effect) {
    const [code, value] = e;
    switch (code) {
      case 0x8: this.pan = clamp((value - 128) / 127, -1, 1); break;
      case 0xe0: case 0xef: break; // they do nothing here
      case 0x15: if (this.plays?.vol) this.setup.lost.envelope++; break;
      case 0x21: if (value >> 4 === 1) this.toPeriod(this.period - (value & 15) / 4); else if (value >> 4 === 2) this.toPeriod(this.period + (value & 15) / 4); break;
      default: super.first(e);
    }
  }
  protected fineOf(value: number) { return (value - 8) * 12.5; }

  protected later(e: Effect, t: number, tick: number) {
    const [code, value] = e, up = value >> 4, down = value & 15;
    if (code === 0x14 && t > 0 && t === value) this.release(tick);
    else if (code === 0x19 && t > 0) this.pan = clamp(this.pan + (up || -down) / 128, -1, 1);
    else if (code === 0x1b && (t > 0 || !this.cell.column) && ++this.retrig >= down && down) {
      this.retrig = 0;
      if (t === 0 && this.cell.note !== undefined) return; // struck just now
      this.vol = clamp(RETRIG[up](this.vol * 64) / 64, 0, 1);
      if (this.note) this.start(tick, this.note.pitch, 0);
    } else if (code === 0x1d && t > 0) {
      if (--this.tremor.left < 0) this.tremor = this.tremor.on ? { on: false, left: down } : { on: true, left: up };
    } else super.later(e, t, tick);
  }

  /** The other way round than in ProTracker, and counted from the end of the row. */
  protected arpeggioAt(t: number, speed: number) { return t ? (speed - t) % 3 : 0; }

  protected sway() {
    const v = this.plays?.vibrato;
    if (!v) return 0;
    if (!this.off) this.swayed = Math.min(1, this.swayed + (v.sweep ? 1 / v.sweep : 1));
    this.swayAt = (this.swayAt + v.rate) % 256;
    const x = this.swayAt / 256, wave = v.shape === 1 ? (x >= 0.5 ? 1 : -1) : v.shape === 2 ? 2 * ((x + 0.5) % 1) - 1 : v.shape === 3 ? 1 - 2 * ((x + 0.5) % 1) : -Math.sin(2 * Math.PI * x);
    return wave * this.swayed * v.depth / 4;
  }

  protected heardVol(vol: number, tick: number): number | undefined {
    const ins = this.plays, env = ins?.vol, { off, at } = this, value = env ? envelopeValue(env, at) : 1, heard = this.has(0x1d) && !this.tremor.on ? 0 : vol;
    const over = !!env && value <= 0 && at >= envelopeEnd(env);
    if (over || (off && this.left <= 0)) return undefined;
    const { left } = this;
    if (env) {
      if (this.letGo !== undefined) {
        const would = envelopeValue(env, this.held);
        this.rest[tick - this.letGo] = would > 0 ? clamp(value * left / would, 0, 1) : left;
        this.held = envelopeAfter(env, this.held, 1, true);
      }
      this.at = envelopeAfter(env, at, 1, !off);
    }
    if (off && ins?.fade) this.left -= 1 / ins.fade;
    // Of a key let go before the note began, MULTI knows nothing: the fade is in its volume
    return off && this.letGo === undefined ? heard * left : heard;
  }

  /** Ends the note. One that was let go rings on by itself if it had the time to; what was cut off has its fade written in. */
  stop(tick: number) {
    const { note: n, letGo, rest } = this, env = this.plays?.vol;
    this.letGo = undefined;
    if (!n || letGo === undefined || !env) { super.stop(tick); return; }
    const died = this.left <= 0 || (envelopeValue(env, this.at) <= 0 && this.at >= envelopeEnd(env)) || (!this.sound?.loop && this.place >= (this.sound?.data.length ?? 0));
    if (died && letGo > n.start) {
      this.note = null;
      n.end = letGo;
      n.tail = Math.max(tick, letGo);
      n.rings = true;
      if (n.moves.some(m => m.vol > 0 && m.tick < letGo)) this.keep(n);
      return;
    }
    const before = n.moves.filter(m => m.tick < letGo), after: Move[] = [];
    let now = n.moves.filter(m => m.tick <= letGo).pop(), next = n.moves.findIndex(m => m.tick > letGo);
    for (let t = letGo; now && t < tick; t++) {
      if (next >= 0 && n.moves[next]?.tick === t) now = n.moves[next++];
      after.push({ ...now, tick: t, vol: Math.round(now.vol * (rest[t - letGo] ?? 0) * 1e4) / 1e4 });
    }
    n.moves = [...before, ...after.filter((m, i) => !i || m.vol !== after[i - 1].vol || m.bend !== after[i - 1].bend || m.pan !== after[i - 1].pan)];
    super.stop(tick);
  }
}
