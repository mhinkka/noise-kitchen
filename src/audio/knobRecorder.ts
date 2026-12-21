// Recording knobs: what the user turns while a recording goes on is written into the knobs' lines (core/recordedLine.ts). It follows each
// movement from the first turn until the hand lets go, and holds the knob where the hand has it meanwhile. Who listens writes it
// into the song (ui/useRecording.ts).
import { canAutomate, stepped, type Line } from '../core/automation';
import type { LanePoint } from '../core/lanes';
import { MASTER } from '../core/mixLines';
import { trackOf } from '../core/song';
import type { ParamDef } from '../core/types';
import type { Automation } from './automation';
import type { NoteRecorder } from './noteRecorder';
import type { Transport } from './transport';

/** A movement that is complete, or as much of it as came before the song jumped. */
export interface Movement {
  /** The track whose knob it is; '' for the master volume. */
  trackId: string;
  /** The engine's id of the module, and the knob. */
  module: string; param: string;
  pd: ParamDef;
  /** Where the knob was before the hand took hold of it. */
  own: number;
  /** The values, by beats of the song. */
  points: Line;
  /** The recording it belongs to (see NoteRecorder.takes). */
  take: number;
}

/** How long after its last turn a knob counts as let go, in seconds: controllers and the mouse wheel do not say when they stop. */
const LET_GO = 0.5;
/**
 * How long a knob must stay to be resting, in seconds. Turned again sooner, it is taken to have moved evenly in between: the mouse and
 * controllers tell of a steady turn in steps.
 */
const REST = 0.15;
/** The place in the song may be read this much earlier than before, in beats, as the speakers' delay varies. Further back it has jumped, as when a loop goes round. */
const BACK = 0.1;
/** The place in the song further on than this since the last look has jumped, in beats. */
const AHEAD = 4;

/** A movement under way. seen: the beat it has been followed to; turned: when the knob was turned last, on the audio clock. */
interface Moving { module: string; param: string; pd: ParamDef; own: number; value: number; points: LanePoint[]; seen: number; turned: number }

/** Records the knobs of the armed track. The engine runs it on the module clock. */
export class KnobRecorder {
  private on = false;
  private was = false;
  private readonly moving = new Map<string, Moving>();
  /** The knobs a hand holds on screen, which say themselves when they are let go. */
  private readonly grabbed = new Set<string>();
  private readonly listeners = new Set<() => void>();
  private readonly writers = new Set<(m: Movement) => void>();

  constructor(private readonly now: () => number, private readonly recorder: NoteRecorder, private readonly transport: Pick<Transport, 'loop'>, private readonly automation: Automation) {
    recorder.subscribe(() => this.changed());
  }

  /** Switches the recording of knobs on or off. */
  setOn(on: boolean) { this.on = on; this.changed(); }

  /** Whether knobs that are turned now are recorded, or will be once a bar has been counted in. */
  readonly isLive = () => this.on && this.recorder.state().recording;
  /** Calls cb whenever isLive changes. Returns a function that stops listening. */
  readonly subscribe = (cb: () => void) => { this.listeners.add(cb); return () => { this.listeners.delete(cb); }; };
  /** Calls cb with movements as they are complete. Returns a function that stops listening. */
  readonly onMovement = (cb: (m: Movement) => void) => { this.writers.add(cb); return () => { this.writers.delete(cb); }; };

  /** Whether turning a knob now is recorded: one of the armed track, or the master volume. */
  records(module: string, pd: ParamDef) {
    const { armed } = this.recorder.state();
    return this.isLive() && canAutomate(pd) && armed !== null && (module === MASTER || trackOf(module) === armed) && this.recorder.placeNow() !== undefined;
  }

  /** The user turns a knob to a value, from `own`. Returns whether that is recorded: then it is heard, and the song must not be changed for it. */
  turn(module: string, param: string, pd: ParamDef, own: number, value: number): boolean {
    if (!this.records(module, pd)) return false;
    const key = keyOf(module, param), m = this.moving.get(key) ?? { module, param, pd, own, value: own, points: [], seen: 0, turned: 0 };
    this.moving.set(key, m);
    this.follow(m);
    const now = this.now();
    if (!m.points.length || stepped(pd) || now - m.turned > REST) add(m.points, m.seen, m.value);
    add(m.points, m.seen, value);
    m.value = value;
    m.turned = now;
    this.automation.hold(module, param, value);
    return true;
  }

  /** The user takes hold of a knob on screen, or lets it go. */
  grab(module: string, param: string, held: boolean) {
    const key = keyOf(module, param);
    if (held) { this.grabbed.add(key); return; }
    this.grabbed.delete(key);
    this.end(key);
  }

  /** Follows the knobs that are held, which the clock calls for. */
  advance() {
    for (const [key, m] of [...this.moving]) {
      this.follow(m);
      if (!this.grabbed.has(key) && this.now() - m.turned >= LET_GO) this.end(key);
    }
  }

  /** Ends every movement, as before the audio context is replaced and its clock starts over. */
  contextLost() { for (const key of [...this.moving.keys()]) this.end(key); }

  private changed() {
    const live = this.isLive();
    if (live === this.was) return;
    this.was = live;
    if (!live) { this.contextLost(); this.grabbed.clear(); }
    this.listeners.forEach(cb => cb());
  }

  /** Keeps up with the song. If that has jumped, the movement so far is handed on, and it goes on from the new place. */
  private follow(m: Moving) {
    const beat = this.recorder.placeNow();
    if (beat === undefined) return;
    if (m.points.length && (beat < m.seen - BACK || beat > m.seen + AHEAD)) {
      const { loop } = this.transport, round = loop && beat < m.seen && m.seen < loop.end && loop.end - m.seen < 1;
      add(m.points, round ? loop.end : m.seen, m.value);
      this.write(m);
      m.own = m.value;
      m.points = [[round ? loop.start : beat, m.value]];
      m.seen = beat;
    }
    // The delay of the speakers may be read a little shorter than before
    m.seen = m.points.length ? Math.max(beat, m.seen) : beat;
  }

  private end(key: string) {
    const m = this.moving.get(key);
    if (!m) return;
    this.moving.delete(key);
    add(m.points, m.seen, m.value); // it rested until it was let go
    // First let go, so that the song the movement is written into takes the knob over
    this.automation.letGo(m.module, m.param);
    this.write(m);
  }

  private write({ module, param, pd, own, points }: Moving) {
    this.writers.forEach(cb => cb({ trackId: trackOf(module) ?? '', module, param, pd, own, points, take: this.recorder.takes }));
  }
}

/** Adds a point to a movement. More turns at one beat make one jump. */
function add(points: LanePoint[], at: number, value: number) {
  const beat = Math.round(at * 1e4) / 1e4, n = points.length, last = points[n - 1];
  if (last?.[0] === beat && (last[1] === value || points[n - 2]?.[0] === beat)) points[n - 1] = [beat, value];
  else points.push([beat, value]);
}

const keyOf = (module: string, param: string) => `${module}:${param}`;
