// What the modules of an instrument can know about the song playing around them, and the helper the
// sequencers use to keep to it. The transport (transport.ts) is the clock behind it.
import type { Bars } from '../core/bars';
import type { Harmony } from '../core/chordFollow';
import { wrap } from '../core/params';
import { stepsIn, type GridStep, type Span } from '../core/songTime';
import { gateSignal, type FedSignal } from './fedSignal';

/** The song as modules see it. */
export interface SongClock {
  /** Whether the song is playing. */
  readonly playing: boolean;
  /** The song's tempo where it is now. */
  readonly bpm: number;
  /** How long the bars of the song are. */
  readonly bars: Bars;
  /** The song's chords and key. */
  readonly harmony: Harmony;
  /** The stretches of the song newly due: each is given for one run of the module clock, a little ahead of time. */
  readonly spans: readonly Span[];
  /** A number that changes whenever spans does. */
  readonly serial: number;
  /** The beat playing now, or where the song stands while stopped. */
  position(): number;
  /** Whether the sequencer with this engine id keeps to the song: it is on a track that follows it. */
  follows(id: string): boolean;
  /** Whether the sequencer was stopped with the song, and so waits although its Run is on. */
  isHeld(id: string): boolean;
  /** Lets a held sequencer go, so that its Run works again while the song is stopped. */
  release(id: string): void;
}

/** What runs a sequencer: nothing, its own tempo, or the song. */
export type RunMode = 'off' | 'free' | 'song';

/**
 * One sequencer's link to the song. While the song plays, the sequencer steps with it, at the step it
 * would have reached had the song played from the start. Stopping the song stops it too. With the song
 * stopped it runs by itself as it always has, once its Run is switched off and on again.
 */
export class SongFollower {
  private seen = -1;
  /** The grid step that counts as step 0: the song's first, unless the sequencer was reset since. */
  private origin = 0;
  private resetDue = false;

  /** song: the song around it. id: the module's engine id. */
  constructor(private readonly song: () => SongClock, private readonly id: string) {}

  /** What runs the sequencer now. run: whether it is switched on. Ask at every tick, as switching off lets go of a hold. */
  mode(run: boolean): RunMode {
    const song = this.song();
    if (!run) { if (!song.playing) song.release(this.id); return 'off'; }
    if (!song.follows(this.id)) return 'free';
    if (song.playing) return 'song';
    return song.isHeld(this.id) ? 'off' : 'free';
  }

  /** The song's tempo now. */
  get bpm() { return this.song().bpm; }

  /**
   * The steps newly due on a grid of perBeat steps to the beat. Each is given once. n counts from the start
   * of the song, or from the last reset, until the song jumps; it can be negative only after a jump is undone.
   */
  steps(perBeat: number): GridStep[] {
    const song = this.song();
    if (song.serial === this.seen) return [];
    this.seen = song.serial;
    const out: GridStep[] = [];
    for (const span of song.spans) {
      if (span.jump) { this.origin = 0; this.resetDue = false; }
      for (const s of stepsIn(span, perBeat)) {
        if (this.resetDue) { this.origin = s.n; this.resetDue = false; }
        out.push({ ...s, n: s.n - this.origin });
      }
    }
    return out;
  }

  /** The song as a clock of perBeat pulses to the beat, each half as long as its step, for showing what it stands in for; null while the song does not run the sequencer. */
  clock(perBeat: number): FedSignal | null {
    const song = this.song();
    return song.playing && song.follows(this.id) ? gateSignal(wrap(song.position() * perBeat, 1) < 0.5) : null;
  }

  /** Makes the next step the first one again, as a Reset does. */
  reset() { this.resetDue = true; }
}
