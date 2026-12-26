// Which knobs of the rack a MIDI controller is turning, so that their panels can light them. A store outside React (Observer), as it changes with
// every message: the panels are told only when a knob lights up or goes out, or meets the control that turns it.
import { useSyncExternalStore } from 'react';

/** How a knob is turned: it moves, or the control still has to meet it and moves nothing yet. */
export type Turned = 'moves' | 'waits';

/** See above. A knob is named as the engine knows it: the module's id there and the parameter. */
export class TurnedKnobs {
  /** For how long a knob stays lit after it was last turned, in ms. */
  static readonly LIT = 1200;
  private readonly lit = new Map<string, { module: string; how: Turned; timer: ReturnType<typeof setTimeout> }>();
  private readonly listeners = new Set<() => void>();

  readonly subscribe = (cb: () => void) => {
    this.listeners.add(cb);
    return () => { this.listeners.delete(cb); };
  };

  /** A controller turned a knob. */
  touch(module: string, param: string, how: Turned) {
    const key = `${module} ${param}`, was = this.lit.get(key);
    if (was) clearTimeout(was.timer);
    this.lit.set(key, { module, how, timer: setTimeout(() => { this.lit.delete(key); this.tell(); }, TurnedKnobs.LIT) });
    if (was?.how !== how) this.tell();
  }

  /** How a knob is being turned, or undefined if it is not. */
  of(module: string, param: string): Turned | undefined { return this.lit.get(`${module} ${param}`)?.how; }

  /** The same for any knob inside a sub-patch, at any depth; one that moves counts before one that waits. */
  inside(sub: string): Turned | undefined {
    const all = [...this.lit.values()].filter(k => k.module.startsWith(`${sub}/`));
    return all.find(k => k.how === 'moves')?.how ?? all[0]?.how;
  }

  private tell() { this.listeners.forEach(cb => cb()); }
}

/** The knobs being turned now. */
export const turnedKnobs = new TurnedKnobs();

/** How a knob is being turned by a controller, for its panel. */
export const useTurned = (module: string, param: string) => useSyncExternalStore(turnedKnobs.subscribe, () => turnedKnobs.of(module, param));
/** The same for the knobs inside a sub-patch. */
export const useTurnedInside = (sub: string) => useSyncExternalStore(turnedKnobs.subscribe, () => turnedKnobs.inside(sub));
