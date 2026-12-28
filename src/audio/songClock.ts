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
  /**
   * For a sequencer that the notes of its track run: whether one of them sounds at a beat, or is held by hand now, as they say when it
   * runs. Undefined for any other, which its Run alone switches. run: whether that is on, which counts where TRACK IN plays the notes too.
   */
  notesAt?(id: string, beat: number, run?: boolean): boolean | undefined;
  /** The pitch of the note that a sequencer's track plays at audio time t, now or a little ahead: the one held by hand last, or else the one of the clips that started last; undefined where there is none. */
  noteAt?(id: string, t: number): number | undefined;
  /** Whether a note is held by hand for such a sequencer now. */
  byHand?(id: string): boolean;
  /** Whether the sequencer was stopped with the song, and so waits although its Run is on. */
  isHeld(id: string): boolean;
  /** Lets a held sequencer go, so that its Run works again while the song is stopped. */
  release(id: string): void;
}

/** Reads the stretches of the song newly due, each of them once however often it is asked. */
export class SpanReader {
  private seen = -1;

  /** song: the song around the module. */
  constructor(private readonly song: () => SongClock) {}

  /** The stretches not given yet. */
  next(): readonly Span[] {
    const { serial, spans } = this.song();
    if (serial === this.seen) return [];
    this.seen = serial;
    return spans;
  }
}

/** A step of the song for a sequencer. quiet: the track has no note there, so it is only counted (see AudioModule.quietly). */
export interface SongStep extends GridStep { quiet: boolean }

/** What a running sequencer is run by: its Run, notes of its track or keys held, or a clock patched in. undefined: it does not run now. */
export type RanBy = 'run' | 'notes' | 'clock' | undefined;

/** For how long after a pulse a patched clock counts as running, in seconds. */
const CLOCK_LASTS = 2;

/** What runs a sequencer: nothing, its own tempo, or the song. */
export type RunMode = 'off' | 'free' | 'song';

/**
 * One sequencer's link to the song. While the song plays, the sequencer steps with it, at the step it
 * would have reached had the song played from the start. Stopping the song stops it too. With the song
 * stopped it runs by itself as it always has, once its Run is switched off and on again. On a track whose notes nothing else plays, it steps
 * while they last, whatever its Run says, and also while a key is held, with the song stopped at its own tempo (decision 196).
 */
export class SongFollower {
  private readonly due: SpanReader;
  /** The grid step that counts as step 0: the song's first, unless the sequencer was reset since. */
  private origin = 0;
  private resetDue = false;
  /** Whether Run is on, as last told. What has none, as TRACK IN, counts as running. */
  private run = true;
  /** What the last mode said, whether a clock was patched then, and when that last came. */
  private last: RunMode = 'off';
  private clocked = false;
  private clockAt = -Infinity;

  /** song: the song around it. id: the module's engine id. */
  constructor(private readonly song: () => SongClock, private readonly id: string) { this.due = new SpanReader(song); }

  /** What runs the sequencer now. run: whether it is switched on. Ask at every tick, as switching off lets go of a hold. clocked: whether a clock is patched, which has the say in place of the song. */
  mode(run: boolean, clocked = false): RunMode {
    this.run = run;
    this.clocked = clocked;
    return (this.last = this.modeNow(run, clocked));
  }

  /** A pulse of the clock patched in, at time t. */
  clockCame(t: number) { this.clockAt = t; }

  /** What runs the sequencer at audio time now, for showing it. */
  ranBy(now: number): RanBy {
    if (this.clocked) return now - this.clockAt < CLOCK_LASTS ? 'clock' : undefined;
    if (this.last === 'off') return undefined;
    const song = this.song(), byNotes = this.last === 'song' ? song.notesAt?.(this.id, song.position(), this.run) : (!!song.byHand?.(this.id) && (!this.run || song.isHeld(this.id))) || undefined;
    return byNotes === undefined ? 'run' : byNotes ? 'notes' : undefined;
  }

  /** What lets a step of a patched clock at time t be heard, for a sequencer that heeds its Run beside a clock. As without one, notes that run it have the say in the song, and with the song stopped a held key or Run. */
  clockedBy(run: boolean, t: number): RanBy {
    const song = this.song(), byRun = run ? 'run' : undefined;
    if (song.notesAt?.(this.id, 0, run) === undefined) return byRun;
    if (song.byHand?.(this.id)) return 'notes';
    return song.playing && song.follows(this.id) ? (song.noteAt?.(this.id, t) === undefined ? undefined : 'notes') : byRun;
  }

  /** Whether such a sequencer goes by its clock now. Where notes run it that is all through the song, so that it keeps its place between them. */
  clockedOn(run: boolean, now: number): boolean {
    const song = this.song();
    return this.clockedBy(run, now) !== undefined || (song.playing && song.follows(this.id) && song.notesAt?.(this.id, 0, run) !== undefined);
  }

  private modeNow(run: boolean, clocked: boolean): RunMode {
    const song = this.song();
    if (clocked) run = false;
    else if (song.playing && song.follows(this.id)) { if (song.notesAt?.(this.id, 0, run) !== undefined) return 'song'; }
    else if (song.byHand?.(this.id)) return 'free';
    if (!run) { if (!song.playing) song.release(this.id); return 'off'; }
    if (!song.follows(this.id)) return 'free';
    if (song.playing) return 'song';
    return song.isHeld(this.id) ? 'off' : 'free';
  }

  /** The song's tempo now. */
  get bpm() { return this.song().bpm; }

  /**
   * The steps newly due on a grid of perBeat steps to the beat. Each is given once. n counts from the start
   * of the song, or from the last reset, until the song jumps; it can be negative only after a jump is undone. Those without a note are quiet.
   */
  steps(perBeat: number): SongStep[] {
    const song = this.song(), out: SongStep[] = [];
    for (const span of this.due.next()) {
      if (span.jump) { this.origin = 0; this.resetDue = false; }
      for (const s of stepsIn(span, perBeat)) {
        const quiet = song.follows(this.id) && song.notesAt?.(this.id, s.n / perBeat, this.run) === false;
        if (this.resetDue) { this.origin = s.n; this.resetDue = false; }
        out.push({ ...s, n: s.n - this.origin, quiet });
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
