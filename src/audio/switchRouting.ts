// Shared logic for the switch modules (SWITCH and SEQ-SW): a set of signal paths of which one is open
// at a time, opened and closed with short fades so switching an audio signal does not click, plus a
// record of when each change happens, for the panel lights. Kept free of panel code so it can be tested.

/** Time constant of the fade when a switch changes path, in seconds: quick, but too slow to click. */
export const SWITCH_FADE = 0.002;

/**
 * Which path is open, as a list of changes dated on the audio clock. Gates can be handed out a little
 * ahead of time, so a change may lie in the future: at(now) says which path is open at a given moment.
 */
export class SwitchTimeline {
  /** Changes in time order; the first one is the starting state, dated -Infinity. */
  private changes: { t: number; v: number }[];

  constructor(start = 0) { this.changes = [{ t: -Infinity, v: start }]; }

  /** The path chosen last, whenever it takes over: what the next change starts from. */
  get latest() { return this.changes[this.changes.length - 1].v; }

  /** When the path open at time now took over. */
  since(now: number) { this.at(now); return this.changes[0].t; }

  /** Records that path v opens at time t. A change dated before the last one replaces those after it. */
  set(v: number, t: number) {
    this.changes = this.changes.filter(c => c.t < t);
    this.changes.push({ t, v });
  }

  /** The path open at time now. Forgets changes older than the one in force, so the list stays short. */
  at(now: number) {
    let i = 0;
    while (i + 1 < this.changes.length && this.changes[i + 1].t <= now) i++;
    if (i > 0) this.changes = this.changes.slice(i);
    return this.changes[0].v;
  }
}

/** How close together the notes of a chord come, in seconds: played by hand, never quite at once. */
const CHORD = 0.03;

/**
 * The turns that the voices of a SWITCH take in Toggle mode. They count them together, so that notes one after another take turns whichever voice
 * plays them; the notes of a chord share one. A voice keeps the turn it got until its next note.
 */
export class SharedTurns {
  private turn = 0;
  private at = -Infinity;

  /** The turn for a voice's gate at time t. last: the one it had. Its own next gate is always a new turn. */
  next(last: number, t: number) {
    if (last === this.turn || Math.abs(t - this.at) > CHORD) { this.turn++; this.at = t; }
    return this.turn;
  }

  /** Begins again from turn 0. */
  restart() { this.turn = 0; this.at = -Infinity; }
}

/**
 * Opens path `open` of a set of gains at time t and closes the others, each with a short fade.
 * Each gain is one path: a GainNode between an input and the output it may reach.
 */
export function openPath(gains: readonly GainNode[], open: number, t: number) {
  gains.forEach((g, i) => {
    g.gain.cancelScheduledValues(t);
    g.gain.setTargetAtTime(i === open ? 1 : 0, t, SWITCH_FADE);
  });
}

/**
 * The step of a sequential switch: moves on one step per clock through the first `steps` positions,
 * or to a random other position, and back to the first on reset.
 */
export class SwitchStepper {
  /** The position now, from 0. */
  step = 0;
  /** Whether the next clock should go to the first step (after a reset, or at the start). */
  private fresh = true;

  /** Moves on one clock: to the next step (wrapping), or with random to any other active step. Returns the new step. */
  clock(steps: number, random: boolean, rand = Math.random) {
    steps = Math.max(1, Math.round(steps));
    if (this.fresh) { this.fresh = false; this.step = 0; return this.step; }
    if (random && steps > 1) {
      const pick = Math.floor(rand() * (steps - 1)); // any step but the current one
      this.step = pick >= this.step ? pick + 1 : pick;
      if (this.step >= steps) this.step = 0;
    } else this.step = (this.step + 1) % steps;
    return this.step;
  }

  /** Goes back to the first step at once; the next clock stays there, as on hardware. */
  reset() { this.step = 0; this.fresh = true; }

  /** Jumps to step s (from the panel); the next clock moves on from it. */
  jump(s: number) { this.step = s; this.fresh = false; }
}
