// Lets the voices of polyphonic modules rest while nobody can hear them (core/voiceRest.ts has the rules), so that a
// song costs what it plays rather than what it could play.
import type { PolyLayout } from '../core/poly';
import type { Patch } from '../core/types';
import { restGroups, restTrack, type IdleTest, type RestGroup, type VoiceOf } from '../core/voiceRest';
import type { AudioModule } from './AudioModule';
import { PolyModule } from './PolyModule';

/** Puts voices to rest and wakes them, for the modules an engine runs. */
export class VoiceRest {
  private groups = new Map<string, RestGroup>();
  /** The voices that rest once every envelope has run out. The last VCA before the output, for one, never does. */
  private sleepers: readonly VoiceOf[] = [];
  /** Whether voices may rest. Off, every voice is computed, as when all of them sound: for measuring how heavy a rack can get. */
  enabled = true;

  /** modules: the engine's running modules, by id; now: the audio clock. */
  constructor(private readonly modules: ReadonlyMap<string, AudioModule>, private readonly now: () => number) {}

  /** Takes over a changed patch: voices the change lets be heard wake at once. */
  setPatch(p: Patch, layout: PolyLayout) {
    this.groups = this.enabled ? restGroups(p, layout) : new Map();
    this.sleepers = [...this.groups.values()].flatMap(g => [...g.resting(() => true)]);
    const can = new Set([...this.groups.values()].flatMap(g => g.voices.map(v => v.m)));
    for (const [id, m] of this.modules) if (m instanceof PolyModule && !can.has(id)) for (let v = 0; v < m.n; v++) m.restVoice(v, false);
    this.update();
  }

  /** Puts to rest what has died away since the last call. The engine calls it on every tick. */
  update() { for (const g of this.groups.values()) this.apply(g); }

  /** How many of the voices that can rest are computed now, as a share of them, 0 to 1. 1 if none can rest. */
  awake(): number {
    if (!this.sleepers.length) return 1;
    const awake = this.sleepers.filter(v => { const m = this.modules.get(v.m); return !(m instanceof PolyModule && m.isResting(v.voice)); });
    return awake.length / this.sleepers.length;
  }

  /** An envelope has been given a note, now or a little ahead: what it lets be heard wakes at once. */
  stirred(moduleId: string) {
    const g = this.groups.get(restTrack(moduleId));
    if (g) this.apply(g);
  }

  private apply(g: RestGroup) {
    const now = this.now();
    const idle: IdleTest = (id, voice) => {
      const m = this.modules.get(id);
      return !!m && (m instanceof PolyModule ? m.voices[voice] : m).idleAt(now);
    };
    const resting = g.resting(idle);
    for (const v of g.voices) {
      const m = this.modules.get(v.m);
      if (m instanceof PolyModule) m.restVoice(v.voice, resting.has(v));
    }
  }
}
