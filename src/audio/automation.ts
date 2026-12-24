// Plays the lines of automated knobs (core/automation.ts): while the song plays it holds each knob where its line is, and
// gives it back when the song has stopped. Knobs are those of modules, of the mix (core/mixLines.ts), and those that a SCENES
// module with a line moves (core/sceneLines.ts). The engine runs it on the module clock, after the transport.
import { lineAt, type PlayedLine } from '../core/automation';
import { between } from '../core/scenes';
import { trackOf } from '../core/song';
import { sceneValue, type PlayedScene } from '../core/sceneLines';
import { unswung } from '../core/swing';
import { RING, type Transport } from './transport';

/**
 * What a line can move: a module (AudioModule.drive), a track's strip, or the master volume. undefined gives the knob back its own value.
 * at: the audio time the value is due, for a knob marked timed.
 */
export interface Drivable { drive(param: string, value: number | undefined, at?: number): void }

/** What automation needs of the transport. */
export type SongPlace = Pick<Transport, 'playing' | 'beatOf' | 'tempo'> & {
  /** Whether a track plays clips launched from the grid. Its lines belong to the bars of the timeline, so its knobs then have their own values. */
  left?(trackId: string): boolean;
};

/**
 * Moves knobs along their lines. It never changes the song: a module keeps the knob's own value beside the driven one (see
 * AudioModule.drive). A knob that the user turns while the song plays leaves its line until the song stops, or until `back`.
 */
export class Automation {
  private lines: readonly PlayedLine[] = [];
  private scenes: readonly PlayedScene[] = [];
  /** The knobs held now, by module and knob. */
  private readonly held = new Map<string, { module: string; param: string; value: number }>();
  /** The knobs the user has taken off their lines. */
  private readonly taken = new Set<string>();
  /** The knobs held by the hand while they are recorded, and whether it has let go, so that they only wait for the song to have what was recorded. */
  private readonly hands = new Map<string, { gone: boolean }>();
  private readonly listeners = new Set<() => void>();
  /** When the knobs go back to their own values, once the song has stopped. */
  private until?: number;

  /** module: what has an engine id and can be driven. tick: how often advance is called, in seconds. */
  constructor(private readonly song: SongPlace, private readonly module: (id: string) => Drivable | undefined, private readonly tick: number) {}

  /**
   * Takes over the lines of a changed song, after its modules are in place. While it plays, knobs go to their lines at once, those
   * of modules just built too; while it is stopped, they go back to their own values, so that a knob turned now is heard.
   * scenes: the SCENES modules with lines, whose stored knobs move with them.
   */
  setLines(lines: readonly PlayedLine[], scenes: readonly PlayedScene[], now: number) {
    const others = this.scenes.length > 0;
    this.lines = lines;
    this.scenes = scenes;
    if (others !== scenes.length > 0) this.tell();
    if (!this.song.playing) { this.stopped(); this.release(() => true); return; }
    const kept = new Set([...lines.map(l => keyOf({ module: l.module, param: l.pd.id })),
      ...scenes.flatMap(sc => sc.targets.map(x => keyOf({ module: x.module, param: x.pd.id })))]);
    for (const [key, h] of [...this.hands]) if (h.gone) this.hands.delete(key);
    // A knob taken off its line has its new own value by now
    this.release(key => !this.hands.has(key) && (!kept.has(key) || this.taken.has(key)));
    this.forget(key => !kept.has(key));
    this.follow(now);
  }

  /** Moves the knobs on. */
  advance(now: number) {
    if (this.song.playing) { this.until = undefined; this.follow(now); return; }
    this.stopped();
    if (!this.held.size) return;
    // What still rings must not change its sound, as with the volume of a track
    this.until ??= now + RING;
    if (now >= this.until) this.release(() => true);
  }

  /** To be called when every module is gone, as the audio context is replaced. */
  contextLost() { this.held.clear(); this.until = undefined; }

  /** Tells when the number of knobs off their lines changes. */
  readonly subscribe = (fn: () => void) => { this.listeners.add(fn); return () => { this.listeners.delete(fn); }; };

  /** How many knobs the user has taken off their lines. */
  get offLine() { return this.taken.size; }

  /** Whether lines move knobs that have none of their own: those a SCENES module stores. Their panels must then look at what is heard. */
  readonly movesOthers = () => this.scenes.length > 0;

  /** The user turns a knob, which leaves its line if it is following one. To be called before the song has the new value: the knob waits for that where it is. */
  take(module: string, param: string) {
    const key = keyOf({ module, param });
    if (!this.song.playing || !this.held.has(key) || this.taken.has(key)) return;
    this.taken.add(key);
    this.tell();
  }

  /** Holds a knob where the hand has it while it is recorded, whether it has a line or not. Its own value stays as it is. */
  hold(module: string, param: string, value: number) {
    if (!this.song.playing) return;
    const key = keyOf({ module, param });
    this.hands.set(key, { gone: false });
    this.held.set(key, { module, param, value });
    this.module(module)?.drive(param, value);
    this.forget(k => k === key);
  }

  /** The hand lets go of a recorded knob: it follows its line again once the song has what was recorded. */
  letGo(module: string, param: string) {
    const hand = this.hands.get(keyOf({ module, param }));
    if (hand) hand.gone = true;
  }

  /** Puts every knob the user has taken back on its line, from the next tick. */
  back() { this.forget(() => true); }

  /** Where a knob's line holds it while the song plays, or undefined for one that has its own value. */
  heard(module: string, param: string): number | undefined {
    return this.song.playing ? this.held.get(keyOf({ module, param }))?.value : undefined;
  }

  private forget(which: (key: string) => boolean) {
    const before = this.taken.size;
    for (const key of [...this.taken]) if (which(key)) this.taken.delete(key);
    if (this.taken.size !== before) this.tell();
  }

  /** Once the song has stopped, no knob is off its line or in a hand. */
  private stopped() { this.hands.clear(); this.back(); }

  private tell() { for (const fn of [...this.listeners]) fn(); }

  /** Whether a module is of a track whose lines rest. */
  private rests(module: string) { const track = trackOf(module); return track !== undefined && !!this.song.left?.(track); }

  /** Puts every knob where its line is halfway through the coming tick. */
  private follow(now: number) {
    // A module built again has its own values, also of the knobs in a hand
    for (const key of this.hands.keys()) { const h = this.held.get(key); if (h) this.module(h.module)?.drive(h.param, h.value); }
    if (!this.lines.length) return;
    this.release(key => this.rests(this.held.get(key)!.module) && !this.hands.has(key));
    // Lines are written on the straight grid, as notes are, so that a jump under a swung note comes with it
    const beat = unswung(this.song.beatOf(now + this.tick / 2), this.song.tempo.swing);
    // A timed knob gets the value due at the next tick, with its time, and glides there; the others step to the value in the middle of the tick
    const next = now + this.tick, nextBeat = unswung(this.song.beatOf(next), this.song.tempo.swing);
    for (const l of this.lines) {
      if (this.rests(l.module)) continue;
      const at = { module: l.module, param: l.pd.id };
      if (l.pd.timed) this.put(at, () => lineAt(l.points, l.pd, nextBeat), next);
      else this.put(at, () => lineAt(l.points, l.pd, beat));
    }
    // After the lines, so that Morph, A and B are where their lines or the hand have them
    for (const sc of this.scenes) {
      if (this.rests(sc.module)) continue;
      const knob = (k: 'a' | 'b' | 'morph') => this.held.get(keyOf({ module: sc.module, param: k }))?.value ?? sc.own[k];
      const a = knob('a'), b = knob('b'), morph = knob('morph');
      for (const x of sc.targets) this.put({ module: x.module, param: x.pd.id }, () => sceneValue(x, a, b, morph, between));
    }
  }

  /** Drives a knob to a value, unless the hand has it; nothing for undefined. due: the time the value is due, for a timed knob. */
  private put(at: { module: string; param: string }, value: () => number | undefined, due?: number) {
    const key = keyOf(at);
    if (this.taken.has(key) || this.hands.has(key)) return;
    const v = value();
    if (v === undefined) return;
    this.module(at.module)?.drive(at.param, v, due);
    this.held.set(key, { ...at, value: v });
  }

  /** Gives back the held knobs that `which` picks. */
  private release(which: (key: string) => boolean) {
    for (const [key, k] of [...this.held]) if (which(key)) { this.module(k.module)?.drive(k.param, undefined); this.held.delete(key); }
    if (!this.held.size) this.until = undefined;
  }
}

const keyOf = (k: { module: string; param: string }) => `${k.module}:${k.param}`;
