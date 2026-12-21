// Soft takeover: a control on a MIDI controller moves a knob on screen only once it has met it. Without this a knob would
// jump to wherever the control was left, as after another instrument was shown.

/** How close counts as met, in knob travel (0–1): a little over two steps of a MIDI control. */
const NEAR = 2.5 / 127;
/** For how long a control that is moving keeps its knob, in ms. The knob on screen may be a few messages behind it. */
const MOVING = 300;

/** What became of a move: it moves the knob, or waits until the control has gone up or down to the knob. */
export type Takeover = 'moves' | 'up' | 'down';

/** One control and its knob. target: which knob that was; set: where the knob was put last; at: when. */
interface Hold { target: string; control: number; set?: number; at: number }

/** Remembers for every knob whether its control has met it. */
export class SoftTakeover {
  private readonly holds = new Map<string, Hold>();

  /**
   * A control has moved to `control`, while its knob is at `knob`, both from 0 to 1. now: the time in ms.
   * lands: where the knob will be if it follows, as one with steps snaps. target: the knob, for a control that does not always move the same one:
   * it has to meet each anew.
   */
  move(id: string, control: number, knob: number, now: number, lands = control, target = id): Takeover {
    const h = this.holds.get(id);
    const holds = h?.set !== undefined && h.target === target && (now - h.at < MOVING || Math.abs(knob - h.set) < 1e-4);
    const crossed = !!h && (h.control - knob) * (control - knob) <= 0;
    const met = holds || crossed || Math.abs(control - knob) <= NEAR || Math.abs(lands - knob) < 1e-4;
    this.holds.set(id, { target, control, set: met ? lands : undefined, at: now });
    return met ? 'moves' : control < knob ? 'up' : 'down';
  }
}
