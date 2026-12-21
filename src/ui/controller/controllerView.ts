// What a MIDI controller's knobs are doing, for the bar that shows them: which was touched last, and which wait to meet
// the knob on screen. A store outside React (Observer), as it changes with every message.

/** knob: the controller's knob touched last, from 0; waits: the way it has to turn to meet the knob on screen, if it has not. */
export interface ControllerTouch { knob: number; waits?: 'up' | 'down' }

export class ControllerView {
  /** For how long a knob stays lit after it was touched, in ms. */
  private static readonly LIT = 1500;
  private current: ControllerTouch | null = null;
  private timer = 0;
  private readonly listeners = new Set<() => void>();

  readonly read = () => this.current;
  readonly subscribe = (cb: () => void) => {
    this.listeners.add(cb);
    return () => { this.listeners.delete(cb); };
  };

  /** A knob was touched. */
  touch(knob: number, waits?: 'up' | 'down') {
    clearTimeout(this.timer);
    this.timer = window.setTimeout(() => this.set(null), ControllerView.LIT);
    if (this.current?.knob !== knob || this.current.waits !== waits) this.set({ knob, waits });
  }

  private set(t: ControllerTouch | null) {
    this.current = t;
    this.listeners.forEach(cb => cb());
  }
}
