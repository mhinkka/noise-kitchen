// Plays the lines of automated knobs (core/automation.ts): while the song plays it holds each knob where its line is, and
// gives it back when the song has stopped. The engine runs it on the module clock, after the transport.
import { lineAt, linesOf, type PlayedLine } from '../core/automation';
import { unswung } from '../core/swing';
import type { Patch } from '../core/types';
import type { AudioModule } from './AudioModule';
import { RING, type Transport } from './transport';

/** What automation needs of the transport. */
export type SongPlace = Pick<Transport, 'playing' | 'beatOf' | 'tempo'>;

/**
 * Moves knobs along their lines. It never changes the song: a module keeps the knob's own value beside the driven one (see
 * AudioModule.drive). A knob that the user turns while the song plays leaves its line until the song stops, or until `back`.
 */
export class Automation {
  private lines: readonly PlayedLine[] = [];
  /** The knobs held now, by module and knob. */
  private readonly held = new Map<string, { module: string; param: string; value: number }>();
  /** The knobs the user has taken off their lines. */
  private readonly taken = new Set<string>();
  private readonly listeners = new Set<() => void>();
  /** When the knobs go back to their own values, once the song has stopped. */
  private until?: number;

  /** module: the running module with an engine id. tick: how often advance is called, in seconds. */
  constructor(private readonly song: SongPlace, private readonly module: (id: string) => AudioModule | undefined, private readonly tick: number) {}

  /**
   * Takes over the lines of a changed song, after its modules are in place. While it plays, knobs go to their lines at once, those
   * of modules just built too; while it is stopped, they go back to their own values, so that a knob turned now is heard.
   */
  setLines(patch: Patch, now: number) {
    this.lines = linesOf(patch);
    if (!this.song.playing) { this.release(() => true); this.back(); return; }
    const kept = new Set(this.lines.map(l => keyOf({ module: l.module, param: l.pd.id })));
    // A knob taken off its line has its new own value by now
    this.release(key => !kept.has(key) || this.taken.has(key));
    this.forget(key => !kept.has(key));
    this.follow(now);
  }

  /** Moves the knobs on. */
  advance(now: number) {
    if (this.song.playing) { this.until = undefined; this.follow(now); return; }
    this.back();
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

  /** The user turns a knob, which leaves its line if it is following one. To be called before the song has the new value: the knob waits for that where it is. */
  take(module: string, param: string) {
    const key = keyOf({ module, param });
    if (!this.song.playing || !this.held.has(key) || this.taken.has(key)) return;
    this.taken.add(key);
    this.tell();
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

  private tell() { for (const fn of [...this.listeners]) fn(); }

  /** Puts every knob where its line is halfway through the coming tick. */
  private follow(now: number) {
    if (!this.lines.length) return;
    // Lines are written on the straight grid, as notes are, so that a jump under a swung note comes with it
    const beat = unswung(this.song.beatOf(now + this.tick / 2), this.song.tempo.swing);
    for (const l of this.lines) {
      const at = { module: l.module, param: l.pd.id }, key = keyOf(at);
      if (this.taken.has(key)) continue;
      const value = lineAt(l.points, l.pd, beat);
      this.module(l.module)?.drive(l.pd.id, value);
      this.held.set(key, { ...at, value });
    }
  }

  /** Gives back the held knobs that `which` picks. */
  private release(which: (key: string) => boolean) {
    for (const [key, k] of [...this.held]) if (which(key)) { this.module(k.module)?.drive(k.param, undefined); this.held.delete(key); }
    if (!this.held.size) this.until = undefined;
  }
}

const keyOf = (k: { module: string; param: string }) => `${k.module}:${k.param}`;
