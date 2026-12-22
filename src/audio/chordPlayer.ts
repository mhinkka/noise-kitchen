// Lets a chord be heard on a track for a moment, as while chords are chosen.
import { TrackPlayer, type TrackPlayerHost } from './trackPlayer';

/** How long a chord is held, in milliseconds. */
const HOLD = 900;

/** Plays one chord at a time; nothing of it is recorded. */
export class ChordPlayer {
  private readonly player: TrackPlayer;
  private timer = 0;

  constructor(host: TrackPlayerHost) { this.player = new TrackPlayer(host, 'preview'); }

  /** Plays pitches together, in place of the last ones. */
  play(trackId: string, pitches: readonly number[], vel: number) {
    this.stop();
    for (const pitch of pitches) this.player.on(trackId, pitch, vel);
    this.timer = window.setTimeout(() => this.stop(), HOLD);
  }

  /** Lets go of the chord. */
  stop() {
    window.clearTimeout(this.timer);
    this.player.allOff();
  }
}
