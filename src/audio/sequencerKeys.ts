// The keys of a track whose notes run a sequencer: whoever plays the track by hand (see TrackPlayer) holds them down here,
// and the sequencer runs meanwhile. The transport asks. See decision 196.
import { engineId } from '../core/song';
import { LiveNotes } from './liveNotes';
import type { NoteReceiver, NoteSource } from './noteReceiver';

/** What the keys need from the engine. */
export interface SequencerKeysHost {
  /** Starts audio if the browser has it suspended. */
  resume(): void;
  /** A note is played live, or let go of when vel is 0: for the recorder and for what shows it. */
  notePlayed(moduleId: string, pitch: number, vel: number, t: number): void;
}

/** Stands in for a module that plays notes. Of its pitches only the last one held counts, for a sequencer that follows it. */
export class SequencerKeys implements NoteReceiver {
  private readonly held = new Set<number>();
  /** The notes of the piano roll that are let to be heard, which are not recorded. */
  private readonly previewed = new Set<number>();
  private readonly live: LiveNotes;

  /** alone: whether nothing else gets the notes, as a TRACK IN patched for their pitch would, and tell of them. */
  constructor(private readonly host: SequencerKeysHost, trackId: string, alone: () => boolean) {
    const id = engineId(trackId, 'sequencer keys');
    this.live = new LiveNotes((pitch, vel, t) => {
      if (vel > 0) this.held.add(pitch); else this.held.delete(pitch);
      if (alone()) host.notePlayed(id, pitch, vel, t);
    });
  }

  /** Whether any is held down, or by the pedal. */
  get down() { return this.held.size + this.previewed.size > 0; }

  /** The one pressed last of those held, if any. */
  get pitch(): number | undefined { return [...this.previewed, ...this.held].pop(); }

  noteOn(pitch: number, vel: number, t: number, source: NoteSource) {
    this.host.resume();
    if (source === 'live') this.live.on(pitch, vel, t); else this.previewed.add(pitch);
  }
  noteOff(pitch: number, t: number, source: NoteSource) { if (source === 'live') this.live.off(pitch, t); else this.previewed.delete(pitch); }
  allOff(t: number, source: NoteSource) { if (source === 'live') this.live.allOff(t); else this.previewed.clear(); }
  sustain(down: boolean, t: number) { this.live.sustain(down, t); }
}
