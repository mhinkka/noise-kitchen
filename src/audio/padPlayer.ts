// Pads that play drums: a pad may play another drum than the note it sends, and the same drum may be on several pads.
import type { TrackPlayer } from './trackPlayer';

/** Plays the pads through a TrackPlayer. Each pad ends the drum it started, whatever has been put on it since. */
export class PadPlayer {
  /** The drum each pad that is down started, or null for one that is silent. */
  private readonly down = new Map<string, number | null>();

  constructor(private readonly player: Pick<TrackPlayer, 'on' | 'off' | 'allOff'>) {}

  /** Strikes a pad, known by a name of its own. drum: what it plays, or null for nothing. */
  strike(pad: string, trackId: string, drum: number | null, vel: number) {
    this.letGo(pad);
    this.down.set(pad, drum);
    if (drum !== null) this.player.on(trackId, drum, vel);
  }

  /** Lets go of a pad, if it is down. Returns whether it was. A drum that another pad still holds goes on. */
  letGo(pad: string): boolean {
    const drum = this.down.get(pad);
    if (!this.down.delete(pad)) return false;
    if (typeof drum === 'number' && ![...this.down.values()].includes(drum)) this.player.off(drum);
    return true;
  }

  /** Lets go of all pads. */
  allOff() { this.down.clear(); this.player.allOff(); }
}
