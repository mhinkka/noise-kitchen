// MULTI's sound: the note of each gate, played with the sample of its zone.
import { sameLoop, zoneAt, zoneIndexOf, EMPTY_MULTI, type Multi, type Zone } from '../core/multi';
import type { PlayingNote } from '../core/playPlace';
import type { ModuleState } from '../core/types';
import { AudioModule, type AudioHost } from './AudioModule';
import { MultiNote } from './multiNote';
import { zoneSounds, type ZoneSound } from './zoneSounds';

/** Output level at full Level, in volts. */
const OUT_V = 5;
/** Release at the top of its travel: notes do not fade by themselves. */
export const NO_FADE = 20;
/** C4, at 0 V. */
const MIDDLE = 60;

/** A note that is heard now, the zone it started with, when, and where in an envelope it is (see MultiNote.envelopePlace). */
export interface ZoneNote extends PlayingNote { zone: Zone; begun: number; envelope(which: 'vol' | 'pan'): number | undefined }

/** MULTI audio: one note at a time; it plays chords as several voices (PolyModule). */
export class MultiAudio extends AudioModule {
  private readonly bus: GainNode;
  private readonly level: GainNode;
  private readonly voct: GainNode;
  private readonly probes: Record<'voct' | 'start', AnalyserNode>;
  private readonly probe = new Float32Array(32);
  private multi: Multi = EMPTY_MULTI;
  /** The sounds of the zones as they are now; those that are loading or missing are not in it. */
  private sounds = new Map<Zone, ZoneSound>();
  private missing = new Set<string>();
  private loads = 0;
  private note: MultiNote | null = null;
  /** All notes that have not ended: the last one, and those that gave way to it but may still be heard. */
  private readonly live = new Set<MultiNote>();

  constructor(host: AudioHost, id: string, params: Record<string, number>) {
    super(host, id, params);
    this.bus = this.gain(1);
    this.level = this.gain(OUT_V * 0.8);
    const split = this.own(new ChannelSplitterNode(this.ctx, { numberOfOutputs: 2 }));
    // The velocity opens it from 0 to 10 V; without a cable it is open
    this.input('vel').connect(this.gain(0.1)).connect(this.bus.gain);
    // Always two channels, also while nothing plays
    const stereo = this.own(new GainNode(this.ctx, { channelCount: 2, channelCountMode: 'explicit' }));
    this.bus.connect(this.level).connect(stereo).connect(split);
    (['l', 'r'] as const).forEach((p, i) => split.connect(this.output(p, this.gain(1)), i));
    const voct = this.input('voct'), start = this.input('start');
    this.voct = this.gain(1200);
    voct.connect(this.voct);
    this.probes = { voct: this.analyser(voct, 32), start: this.analyser(start, 32) };
    this.gateInput('gate', (on, t) => (on ? this.play(this.volts('voct', t), t) : this.letGo(t)));
  }

  update(state: ModuleState) {
    super.update(state);
    const next = state.multi ?? EMPTY_MULTI;
    if (next !== this.multi) { this.multi = next; this.load(); }
  }

  samplesChanged(ids: ReadonlySet<string>) { if (this.multi.zones.some(z => ids.has(z.sample))) this.load(); }

  /** Gets the sounds of all zones. Until a new one is ready, its zone sounds as before if only its loop moved. */
  private load() {
    const { zones } = this.multi, n = ++this.loads, before = [...this.sounds];
    this.sounds = new Map(zones.flatMap(z => { const same = before.find(([o]) => o.sample === z.sample && sameLoop(o.loop, z.loop)); return same ? [[z, same[1]] as const] : []; }));
    if (!zones.length) { this.missing = new Set(); return; }
    this.host.track(Promise.all(zones.map(z => zoneSounds.zone(this.ctx, z.sample, z.loop))).then(found => {
      if (n !== this.loads) return; // changed again meanwhile
      this.sounds = new Map(zones.flatMap((z, i) => (found[i] ? [[z, found[i]!] as const] : [])));
      this.missing = new Set(zones.flatMap((z, i) => (found[i] ? [] : z.sample)));
      const now = this.note && zones[zoneIndexOf(zones, this.note.zone)];
      const sound = now && this.sounds.get(now);
      if (sound) this.note!.moveLoop(sound);
    }));
  }

  /** Whether a sample is not in this browser. */
  isMissing(sample: string) { return this.missing.has(sample); }

  /** The sound of a zone of the module now, for drawing it; undefined while it is loading or missing. */
  soundOf(zone: Zone) { return this.sounds.get(zone); }

  /** The voltage of an input at a time: from the module that planned it, or else as it is now. */
  private volts(port: 'voct' | 'start', t: number): number {
    if (!this.isPatched(port)) return 0;
    const planned = this.host.sourceVolts(this.id, port, 0, t);
    return planned ?? this.read(port);
  }

  private read(port: 'voct' | 'start') { this.probes[port].getFloatTimeDomainData(this.probe); return this.probe[this.probe.length - 1] || 0; }

  protected onPatched(port: string, on: boolean) { if (port === 'vel') this.setNow(this.bus.gain, on ? 0 : 1); }

  protected onParam(k: string, v: number) {
    if (k === 'level') this.smooth(this.level.gain, v * OUT_V);
    else if (k === 'pitch') this.note?.transpose(v);
  }

  /** Plays the note of a voltage at time t. shift: semitones to add, where V/Oct does not carry its pitch; n: the note whose zone plays, if not that of the voltage. */
  private play(volts: number, t: number, shift = 0, n = Math.round(MIDDLE + 12 * volts)) {
    this.note?.cut(t);
    this.note = null;
    const zone = zoneAt(this.multi, n), sound = zone && this.sounds.get(zone);
    if (!zone || !sound) return;
    const skip = Math.min(1, Math.max(0, this.volts('start', t) / 10));
    const { vol, pan } = this.multi;
    const note: MultiNote = new MultiNote({
      ctx: this.ctx, out: this.bus, voct: this.voct, zone, sound, vol, pan, skip, cents: 1200 * volts, transpose: this.params.pitch + shift,
      onEnd: () => { this.live.delete(note); if (this.note === note) this.note = null; },
    }, t);
    this.note = note;
    this.live.add(note);
  }

  private letGo(t: number) {
    const { rel } = this.params, vol = this.multi.vol, ends = !!vol && vol.points[vol.points.length - 1][1] === 0;
    // A note that nothing else would end always fades
    this.note?.letGo(t, rel >= NO_FADE && ends ? undefined : rel);
  }

  /** Plays the root note of a zone from the panel, or lets it go. */
  audition(zone: Zone | null) {
    const t = this.ctx.currentTime;
    if (zone) { const v = this.isPatched('voct') ? this.read('voct') : 0; this.play(v, t, zone.root - MIDDLE - 12 * v, zone.root); }
    else this.letGo(t);
  }

  tick(now: number) { this.note?.tick(now); }

  /** The notes heard now: none, one, or two while one gives way to the next. */
  playing(): ZoneNote[] { return [...this.live].filter(n => n.sounding).map(n => ({ zone: n.zone, begun: n.start, at: () => n.position(this.read('voct')), envelope: which => n.envelopePlace(which) })); }

  destroy() { this.note?.cut(this.ctx.currentTime); super.destroy(); }
}
