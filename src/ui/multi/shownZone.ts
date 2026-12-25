// Which of MULTI's samples the wave in its panel shows: the one played last, while it sounds, or else the one chosen in the list. The settings
// stay those of the chosen one, so that nothing changes under the hand that turns them.

/** How long the wave of a note stays after it, in ms, so that it does not flicker between the hits of a beat. */
const STAYS = 700;
/** How long the chosen one shows after its settings were touched, in ms, whatever plays. */
const HANDS_OFF = 4000;

/** A note heard now: which sample it plays, by its place in the list, and when it began. */
export interface HeardZone { index: number; begun: number }

/** Keeps which one shows. */
export class ShownZone {
  private last?: { index: number; until: number };
  private restUntil = -Infinity;
  private hovered = false;

  /** now: a clock, in ms from any start. */
  constructor(private readonly now: () => number = () => performance.now()) {}

  /** The mouse came over the wave and the settings, or left them. */
  hover(on: boolean) { this.hovered = on; }

  /** The user chose a sample or did something to it: that one shows for a while. */
  touched() { this.restUntil = this.now() + HANDS_OFF; this.last = undefined; }

  /** The one to show, among `count`, with what is heard now. */
  at(heard: readonly HeardZone[], chosen: number, count: number): number {
    const now = this.now();
    if (this.hovered || now < this.restUntil) return chosen;
    if (heard.length) this.last = { index: heard.reduce((a, b) => (b.begun >= a.begun ? b : a)).index, until: now + STAYS };
    const { last } = this;
    return last && now < last.until && last.index < count ? last.index : chosen;
  }
}
