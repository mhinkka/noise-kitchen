// Where in its sample a sounding note is, worked out from its pitch as time goes by, for showing it in a picture of the sample. Pure rules, shared
// by SAMPLER and MULTI.

/** A part of a sample that repeats, in seconds. both: to and fro in turn. */
export interface Round { from: number; to: number; both?: boolean }
/** A note that is heard now. at: where in its sample it is, as a share of its length, or null while it goes round a loop too fast to be followed. */
export interface PlayingNote { at(): number | null }

/** The shortest round of a loop that the eye can follow, in seconds: at a faster one, a line would be anywhere in it at each frame. */
const SEEN_ROUND = 0.15;

/** The place of one note, from time start on at a place in the sample; all in seconds. */
export class PlayPlace {
  /** When it ends, once that is known. */
  stops = Infinity;
  private now: number;

  constructor(private readonly start: number, private secs: number, private loop?: Round) { this.now = start; }

  /** Whether it is heard at a time: a note is made a little before it starts, and may have been cut off. */
  heard(now: number) { return now >= this.start && now < this.stops; }

  /** Goes on to a time, at so many seconds of the sample a second. Gives where it is, or null while it goes round its loop too fast to be followed. */
  at(now: number, pace: number): number | null {
    const t = Math.max(this.now, now), { loop } = this;
    this.secs += (t - this.now) * pace;
    this.now = t;
    return loop && this.secs >= loop.from && (loop.to - loop.from) * (loop.both ? 2 : 1) < SEEN_ROUND * pace ? null : this.inSample();
  }

  /** Goes round another part from here on. */
  moveLoop(loop: Round) { this.secs = this.inSample(); this.loop = loop; }

  private inSample() {
    const { secs, loop } = this;
    if (!loop || secs < loop.to) return secs;
    const n = loop.to - loop.from, k = (secs - loop.from) % (loop.both ? 2 * n : n);
    return k < n ? loop.from + k : loop.to - (k - n);
  }
}
