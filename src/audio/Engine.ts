// Web Audio engine: keeps one AudioModule per module in the patch and connects them as cabled.
import { isAppleTouch } from './device';
import { RateRotation } from './rateRotation';
import { polyLayout, type PolyLayout } from '../core/poly';
import { linesOf } from '../core/automation';
import { MASTER, MIX, playedMixLines } from '../core/mixLines';
import { playedScenes } from '../core/sceneLines';
import { engineId, masterVol, songEnginePatch, trackLevels, trackOf, type Song, type TrackLevel } from '../core/song';
import type { Cable, Patch } from '../core/types';
import { getSpec } from '../modules';
import type { AudioHost, AudioModule } from './AudioModule';
import { Automation, type Drivable } from './automation';
import { HeldNotes } from './heldNotes';
import { SequencerKeys } from './sequencerKeys';
import { KnobRecorder } from './knobRecorder';
import { strengthOf } from './fedSignal';
import type { NoteReceiver } from './noteReceiver';
import { PolyModule } from './PolyModule';
import { OutputDelay, outputDelayOf } from './outputDelay';
import { TrackBus } from './trackBus';
import { glide } from './glide';
import { BandTap } from './bandTap';
import { LevelTap } from './levelTap';
import { masterLimiter } from './limiter';
import { Metronome } from './metronome';
import { PlayedBuffer } from './playedBuffer';
import { MidiClock } from './midiClock';
import { NoteRecorder } from './noteRecorder';
import { Transport } from './transport';
import { ClipPlayer } from './clipPlayer';
import { recordedThrough } from '../core/recordingRoute';
import { FrozenPlayer, type FrozenSound } from './frozenPlayer';
import { SoundListener } from './soundListener';
import { TakeRecorder } from './takeRecorder';
import { songFitted, songTakes } from '../core/audioClips';
import { VoiceRest } from './voiceRest';

/** Silence between closing the old audio context and opening a new one on a restart, in ms (see renew). */
const RENEW_PAUSE_MS = 300;
/** How often modules get a tick() for scheduling ahead, in milliseconds. */
const TICK_MS = 25;
/** No frozen tracks. */
const NONE: ReadonlyMap<string, FrozenSound> = new Map();
/** Samples per signal-level reading (about 5 ms). */
const METER_SIZE = 256;
/** The voltage shown as full signal strength: a full-scale audio signal. */
const FULL_SCALE = 5;

const sameEnds = (a: Cable, b?: Cable) =>
  !!b && a.from.m === b.from.m && a.from.p === b.from.p && a.to.m === b.to.m && a.to.p === b.to.p;

/** The audio nodes of one plugged cable, and the channel counts they were built for. */
interface Link {
  /** Every node the cable created, first to last; the first is the zero-delay DelayNode. */
  nodes: AudioNode[];
  /** Channels leaving the source and taken by the destination. */
  from: number;
  to: number;
}

/** The audio engine. sync() makes the running audio graph match a patch. */
export class Engine implements AudioHost {
  /** The browser audio context: live, or offline when rendering to a file. A restart replaces a live one (see renew). */
  get ctx(): BaseAudioContext { return this.context; }
  private context!: BaseAudioContext;
  /** Work modules are still doing before they sound (see track). */
  private readonly pending = new Set<Promise<unknown>>();
  /** The master volume, on its way to the limiter; AUDIO modules connect here, or to their track's channel strip. */
  get speakers(): AudioNode { return this.master; }
  private master!: GainNode;
  /** The master volume as a gain, for a fresh context too. */
  private masterVol = 1;
  /** The master limiter, the last node before the output. */
  private limiter!: AudioNode;
  /** Reads what comes out of the limiter; made when its level is first read. */
  private masterTap?: LevelTap;
  /** The same for the bands of pitch. */
  private bandTap?: BandTap;
  /** Silent destination for analysers. */
  get silentSink(): AudioNode { return this.sink; }
  private sink!: AudioNode;
  /** The patch last synced, to build again on a fresh context. */
  private patch: Patch = { modules: [], cables: [] };
  /** The track levels last synced, likewise. */
  private levels: readonly TrackLevel[] = [];
  /** The channel strip of each track, by track id; none while a single rack plays. */
  private readonly buses = new Map<string, TrackBus>();
  /** Who is told when audio starts or stops (see subscribe); they keep listening across restarts. */
  private readonly stateListeners = new Set<() => void>();
  private readonly stateChanged = () => this.stateListeners.forEach(cb => cb());
  private readonly mods = new Map<string, AudioModule>();
  private readonly cables = new Map<string, Cable>();
  /** Stops computing the voices nobody can hear. */
  private readonly voiceRest = new VoiceRest(this.mods, () => this.ctx.currentTime);
  /**
   * The DelayNode each audio cable runs through. Its delay is 0, which adds nothing, except where
   * cables form a loop: there the browser delays it by one block, as Web Audio requires. Without it
   * Firefox silences every module in a loop, such as FUNC triggering itself.
   */
  private readonly links = new Map<string, Link>();
  /** Channels per cable end for the patch last synced. */
  private layout: PolyLayout = polyLayout({ modules: [], cables: [] });
  /** Analysers on patched outputs, keyed "module:port", created when first read. */
  private readonly meters = new Map<string, AnalyserNode>();
  private readonly meterBuf = new Float32Array(METER_SIZE);
  /** Plays the song last synced. It keeps its place when the audio restarts. */
  /** Plays the recordings of audio clips into their tracks' strips. */
  private readonly clips = new ClipPlayer({ ctxOf: () => this.ctx, into: id => this.buses.get(id)?.recordings(), track: work => this.track(work), fittedReady: () => this.transport.recordingsChanged() });
  /** Plays the recordings of frozen tracks into their strips. */
  private readonly frozen = new FrozenPlayer({ ctxOf: () => this.ctx, into: id => this.buses.get(id)?.speakers });
  readonly transport: Transport = new Transport({
    now: () => this.now(), receiver: id => this.get<AudioModule & NoteReceiver>(id), recording: () => this.recorder.state().recording,
    strip: id => this.buses.get(id), audio: this.clips, frozen: this.frozen, keys: id => this.keysOf(id), heldOn: id => this.held.of(id),
  });
  /** The keys that run the sequencers of a track, made when first asked for. */
  private keysOf(trackId: string): SequencerKeys {
    const keys = this.sequencerKeys.get(trackId) ?? new SequencerKeys(this, trackId, () => this.receivers(trackId).length < 2);
    this.sequencerKeys.set(trackId, keys);
    return keys;
  }
  private readonly sequencerKeys = new Map<string, SequencerKeys>();
  get song() { return this.transport; }
  /** Records what is played live into the armed track. */
  /** Records takes from the microphone onto the armed track. correction: how much earlier they go, in seconds. */
  readonly takes = new TakeRecorder({
    ctx: () => (this.ctx instanceof AudioContext ? this.ctx : undefined),
    outputDelay: () => (this.ctx instanceof AudioContext ? outputDelayOf(this.ctx) ?? 0 : 0),
    correction: () => this.takeShift,
  }, this.transport);
  private takeShift = 0;
  /** How much earlier microphone takes go than measured, in seconds (see takes). */
  setTakeShift(seconds: number) { this.takeShift = seconds; }
  /** The notes held by hand on each track now. */
  readonly held = new HeldNotes();
  readonly recorder: NoteRecorder = new NoteRecorder({ now: () => this.now(), delay: () => this.speakerDelay }, this.transport);
  /** How late the speakers are, in seconds. */
  private get speakerDelay() { return this.ctx instanceof AudioContext ? outputDelayOf(this.ctx) ?? 0 : 0; }
  private readonly metronome = new Metronome(this, this.transport);
  /** Hears someone begin to play into the microphone. */
  readonly listener = new SoundListener({ takes: this.takes, metronome: this.metronome, transport: this.transport, output: () => this.limiter });
  /** Moves knobs along the lines of the song last synced. */
  readonly automation: Automation = new Automation(this.transport, id => this.drivable(id), Engine.TICK);
  /** Records the knobs turned while a recording goes on. */
  readonly knobs: KnobRecorder = new KnobRecorder(() => this.now(), this.recorder, this.transport, this.automation);
  /** Tells MIDI devices the song's tempo, once it is given somewhere to send it. */
  readonly midiClock = new MidiClock(this.transport, () => performance.now());
  /** What was played live lately, to be captured. It is kept while the metronome runs all the time. */
  readonly played: PlayedBuffer = new PlayedBuffer({ now: () => this.now(), delay: () => this.speakerDelay }, this.transport, this.metronome);
  /** When the metronome clicks: while recording, always, or never. */
  setMetronome(when: 'recording' | 'always' | 'off') {
    this.clicking = when;
    this.played.keep(when === 'always');
  }
  private clicking: 'recording' | 'always' | 'off' = 'recording';
  /** Watches how late the speakers are behind the computed sound, and restarts the output when it lags (live only). */
  readonly outputDelay: OutputDelay | null = null;

  /**
   * Creates the output chain on a new live audio context, and starts the module clock. Given an
   * offline context instead, it renders into that, and its owner calls tick() as rendering goes on.
   */
  constructor(offline?: OfflineAudioContext) {
    this.useContext(offline ?? Engine.liveContext(this.rates.current()));
    if (offline) return;
    window.setInterval(() => { if (this.ctx.state === 'running') this.tick(); }, TICK_MS);
    // Restarting is left alone while sound is off or a module is busy, such as AUDIO recording
    const host = { get: () => this.ctx as AudioContext, renew: () => this.renew() };
    this.outputDelay = new OutputDelay({ get ctx() { return host.get(); }, renew: host.renew },
      () => !this.off && !this.busy(), isAppleTouch());
  }

  /** Whether a module is in the middle of something a restart of the audio would lose, such as a recording. */
  private busy() { return [...this.mods.values()].some(m => m.busy()); }

  /** The sample rates restarts move through (see rateRotation.ts). */
  private readonly rates = new RateRotation();

  /** A new live audio context, tuned for playing in time; at sampleRate if given, else the device's own. */
  private static liveContext(sampleRate?: number) {
    try { return new AudioContext({ latencyHint: 'interactive', sampleRate }); } catch { return new AudioContext({ latencyHint: 'interactive' }); }
  }

  /** Makes ctx the engine's context: builds the output chain on it and forwards its state changes. */
  private useContext(ctx: BaseAudioContext) {
    this.context = ctx;
    const lim = masterLimiter(ctx);
    lim.connect(ctx.destination);
    this.limiter = lim;
    // A new context starts from the own value: the lines take it over again at the next tick (see Automation.contextLost)
    this.masterDriven = undefined;
    this.master = new GainNode(ctx, { gain: this.masterVol });
    this.master.connect(lim);
    this.masterTap = this.bandTap = undefined; // the last ones went with its context
    const sink = new GainNode(ctx, { gain: 0 });
    sink.connect(ctx.destination);
    this.sink = sink;
    ctx.addEventListener('statechange', this.stateChanged);
  }

  /**
   * Builds the whole rack again on a fresh live audio context, to drop a delay that has built up between
   * the sound and the speakers, and any sound still queued for them. The old context is closed first,
   * and the new one made only after a pause. Each restart also moves to a sample rate not used lately:
   * Safari plays a page's audio contexts through a shared output for each rate, which keeps its delay
   * across new contexts and reloads, and a context at another rate cannot use that output. The new context starts at
   * once if the browser allows, otherwise at the next touch, click or key. Knobs, cables and code carry
   * over; what was sounding starts afresh.
   */
  async renew() {
    if (!(this.ctx instanceof AudioContext) || this.renewing) return;
    try { await this.moveToNewContext(this.ctx); } finally { this.renewing = false; }
    if (this.off) void (this.ctx as AudioContext).suspend().catch(() => {});
    else this.resume();
    this.stateChanged();
  }
  /** Whether a restart goes on. The old context is closed then and the new one not there yet, so a change to the patch waits for it (see sync), and the clock stands at 0 (see now). */
  private renewing = false;

  /** Closes the old context with all that is on it, and builds the patch last synced on a new one. */
  private async moveToNewContext(old: AudioContext) {
    this.knobs.contextLost();
    this.transport.contextLost();
    this.clips.reset();
    this.frozen.reset();
    this.automation.contextLost();
    this.recorder.contextLost();
    this.metronome.contextLost();
    this.played.clear();
    this.held.contextLost();
    this.renewing = true;
    this.build({ modules: [], cables: [] }, []);
    this.masterTap?.destroy();
    this.bandTap?.destroy();
    this.master.disconnect();
    old.removeEventListener('statechange', this.stateChanged);
    await old.close().catch(() => {});
    await new Promise(r => setTimeout(r, RENEW_PAUSE_MS));
    this.useContext(Engine.liveContext(this.rates.next(old.sampleRate)));
    this.build(this.patch, this.levels);
  }

  /**
   * To be called on every touch, click or key on the page: starts audio the browser holds until one.
   * canStart: whether the event is one that lets a page start new sound (on an iPad only the end of a
   * tap, a click or a key, not the start of a touch); only then is a restart the output delay watch
   * asked for carried out, as the Restart audio now button would do it.
   */
  gesture(canStart = true) {
    if (canStart) this.outputDelay?.atGesture();
    this.resume();
  }

  /** Takes everything apart once a render is over, so that the browser can give back its memory. */
  dispose() {
    this.sync({ modules: [], cables: [] });
    this.master.disconnect();
    this.ctx.removeEventListener('statechange', this.stateChanged);
  }

  /** How often the module clock runs, in seconds: an offline render pauses this often to call tick(). */
  static readonly TICK = TICK_MS / 1000;

  /** Runs the module clock once: the song schedules its notes, and modules read gate voltages and schedule what comes next. */
  tick() {
    const now = this.ctx.currentTime;
    this.transport.advance(now);
    this.automation.advance(now);
    this.midiClock.advance(now);
    const { recording } = this.recorder.state(), always = this.clicking === 'always';
    this.metronome.advance(now, always || (this.clicking === 'recording' && recording), always);
    this.played.recording(recording);
    this.recorder.advance();
    this.knobs.advance();
    for (const m of this.mods.values()) { m.scanGates(now); m.tick(now); }
    this.voiceRest.update();
  }

  /** Notes work a module must finish before it sounds (see AudioHost.track). */
  track(work: Promise<unknown>) {
    const p = work.catch(() => {}).finally(() => this.pending.delete(p));
    this.pending.add(p);
  }

  /** Resolves once every module has finished loading what it needs, such as samples and worklets. */
  async settled() {
    while (this.pending.size) await Promise.all([...this.pending]);
  }

  /** Calls cb whenever audio starts or stops. Returns a function that stops listening. */
  readonly subscribe = (cb: () => void) => {
    this.stateListeners.add(cb);
    return () => { this.stateListeners.delete(cb); };
  };

  /** Whether audio is running (not suspended by the browser). */
  readonly isRunning = () => this.ctx.state === 'running';

  /** Whether the user switched audio off with the Audio button. */
  readonly isOff = () => this.off;
  private off = false;

  /** Starts audio if the browser has it suspended (browsers need a user gesture first), unless the user switched it off. */
  resume() { if (!this.off && this.ctx instanceof AudioContext && this.ctx.state !== 'running') this.ctx.resume().catch(() => {}); }

  /** The live audio context, for what is heard beside the song; null while the user has switched sound off, or in a render. */
  readonly liveOutput = () => (!this.off && this.ctx instanceof AudioContext ? this.ctx : null);

  /** Switches all sound on or off (off suspends the audio context, so nothing is computed either). */
  setOn(on: boolean) {
    this.off = !on;
    if (on) this.resume();
    else if (this.ctx instanceof AudioContext) this.ctx.suspend().catch(() => {});
  }

  /** The running audio module with the given id, cast to its class: for a polyphonic module, its first voice. */
  get<T extends AudioModule>(id: string) {
    return this.voices<T>(id)[0];
  }

  /** All voices of a module, in the order of their channels; one for a module that is not polyphonic, none if it is not running. */
  voices<T extends AudioModule>(id: string): readonly (T | undefined)[] {
    const m = this.mods.get(id);
    return (m instanceof PolyModule ? m.voices : [m]) as (T | undefined)[];
  }

  /** Sets the master volume, as a gain. It comes before the limiter, which keeps a loud song from clipping. */
  private setMaster(vol: number) {
    if (vol === this.masterVol) return;
    this.masterVol = vol;
    if (this.masterDriven === undefined) this.glideMaster(vol);
  }

  /** Where a line holds the master volume while the song plays, over its own value; undefined while none does. */
  private masterDriven?: number;
  /** The master volume, as a line moves it (see Automation). */
  private readonly masterKnob: Drivable = {
    drive: (param, v) => {
      if (param !== 'vol' || v === this.masterDriven) return;
      this.masterDriven = v;
      this.glideMaster(v ?? this.masterVol);
    },
  };

  /** What a line with this engine id moves: a module, a track's strip (its MIX) or the master volume. */
  private drivable(id: string): Drivable | undefined {
    if (id === MASTER) return this.masterKnob;
    const track = trackOf(id);
    return track !== undefined && id === engineId(track, MIX) ? this.buses.get(track) : this.mods.get(id);
  }

  /**
   * How loud a track is, as it goes into the mix, or the whole output without one: the peak of the left and the
   * right channel, where 1 is full scale. Silent while the sound is off, and for a track that is not played.
   */
  loudness(trackId?: string): readonly [number, number] {
    if (this.ctx.state !== 'running') return [0, 0];
    if (trackId === undefined) return (this.masterTap ??= new LevelTap(this.limiter, this.sink)).read();
    return this.buses.get(trackId)?.levels() ?? [0, 0];
  }

  /** Writes how loud the whole output is in bands of pitch now, 0–1, from the lowest up: as many as `out` holds. Nothing while the sound is off. */
  bandsNow(out: Float32Array) {
    if (this.ctx.state === 'running') (this.bandTap ??= new BandTap(this.limiter, this.sink)).read(out);
    else out.fill(0);
  }

  /** How much softer a track is now because it ducks under another, in dB. */
  ducked(trackId: string): number {
    return this.ctx.state === 'running' ? this.buses.get(trackId)?.ducked() ?? 0 : 0;
  }

  /**
   * Makes the running audio match a song: every track's instrument, each through its own channel strip, and the master volume.
   * frozen: the recordings that play in place of their tracks' instruments, by track.
   */
  syncSong(s: Song, frozen: ReadonlyMap<string, FrozenSound> = NONE) {
    this.setMaster(masterVol(s));
    const p = songEnginePatch(s, frozen);
    this.playing = s;
    this.sync(p, trackLevels(s));
    this.clips.load(songTakes(s));
    this.clips.fit(songFitted(s));
    this.frozen.set(frozen);
    this.transport.setSong(s, p, frozen);
    this.automation.setLines([...linesOf(p), ...playedMixLines(s)], playedScenes(s), this.ctx.currentTime);
  }

  /** Told that the sound of some samples came or went in this browser: whatever plays them asks for them again. */
  samplesChanged(ids: ReadonlySet<string>) {
    this.mods.forEach(m => m.samplesChanged(ids));
    this.clips.forget(ids);
    if (this.playing) { this.clips.load(songTakes(this.playing)); this.clips.fit(songFitted(this.playing)); }
  }

  /** The song last synced. */
  private playing?: Song;

  /** Adds, changes and removes channel strips so they match the levels, and the patch in where recordings go. */
  private syncBuses(levels: readonly TrackLevel[], p: Patch) {
    const ids = new Set(levels.map(l => l.id));
    for (const [id, bus] of [...this.buses]) if (!ids.has(id)) { bus.destroy(); this.buses.delete(id); }
    for (const l of levels) {
      const bus = this.buses.get(l.id);
      if (bus) bus.set(l); else this.buses.set(l.id, new TrackBus(this, l));
    }
    // Once every strip is there, as a send, or the sound of a track in a group, goes to another track's, and one that ducks listens to another's
    for (const l of levels) {
      const bus = this.buses.get(l.id)!;
      bus.setSends(l.sends, id => this.buses.get(id)?.sendReturn());
      bus.setOutput(l.out && this.buses.get(l.out.to), !!l.out?.direct);
      bus.setDuck(l.duck, l.duck && this.buses.get(l.duck.by));
    }
    const through = recordedThrough(p);
    this.buses.forEach((bus, id) => bus.setThrough(through.has(id)));
  }

  /** The host a module runs in: its track's channel strip, or the engine itself when it is on no track. */
  private hostOf(moduleId: string): AudioHost { return this.buses.get(trackOf(moduleId) ?? '') ?? this; }

  /**
   * Adds, removes, updates and re-cables audio modules so they match the patch. levels: the tracks whose
   * modules the patch holds (see songEnginePatch); none for a single rack. During a restart it is kept for the new context.
   */
  sync(p: Patch, levels: readonly TrackLevel[] = []) {
    this.patch = p;
    this.levels = levels;
    if (!this.renewing) this.build(p, levels);
  }

  /** Does what sync says, on the context there is now. */
  private build(p: Patch, levels: readonly TrackLevel[]) {
    this.syncBuses(levels, p); // before the modules, which are built into their track's strip
    const ids = new Set(p.modules.map(m => m.id));
    const want = new Map(p.cables.map(c => [c.id, c]));
    this.layout = polyLayout(p);
    // A module whose voice count or code changed is built again, so first unplug every cable that touches it
    const codeOf = new Map(p.modules.map(m => [m.id, m.code]));
    const rebuild = new Set([...this.mods].filter(([id, m]) =>
      ids.has(id) && (this.voicesOf(m) !== this.layout.voices(id) || this.codes.get(id) !== codeOf.get(id))).map(([id]) => id));
    for (const c of [...this.cables.values()]) {
      const link = this.links.get(c.id);
      const reshaped = !!link && (link.from !== this.layout.outChannels(c.from.m, c.from.p) || link.to !== this.layout.inChannels(c.to.m, c.to.p));
      if (!sameEnds(c, want.get(c.id)) || reshaped || rebuild.has(c.from.m) || rebuild.has(c.to.m)) this.unplug(c);
    }
    for (const [id, m] of [...this.mods]) if (!ids.has(id) || rebuild.has(id)) { m.destroy(); this.mods.delete(id); this.codes.delete(id); this.held.gone(id); }
    for (const [key, an] of [...this.meters]) {
      const id = key.slice(0, key.indexOf(':'));
      if (!ids.has(id) || rebuild.has(id)) { an.disconnect(); this.meters.delete(key); }
    }
    for (const ms of p.modules) {
      let m = this.mods.get(ms.id);
      if (!m) {
        const Voice = getSpec(ms.type).audio, n = this.layout.voices(ms.id), host = this.hostOf(ms.id);
        m = n > 1 ? new PolyModule(host, ms.id, ms.params, Voice, getSpec(ms.type).def, n) : new Voice(host, ms.id, ms.params);
        m.init();
        this.mods.set(ms.id, m);
        this.codes.set(ms.id, ms.code);
      }
      m.update(ms);
    }
    for (const c of p.cables) if (!this.cables.has(c.id)) this.plug(c);
    this.voiceRest.setPatch(p, this.layout);
  }

  /** The code each running module was built with (SCRIPT modules), to build it again when the code changes. */
  private readonly codes = new Map<string, string | undefined>();

  /** How many voices a running module has. */
  private voicesOf(m: AudioModule) { return m instanceof PolyModule ? m.n : 1; }

  /**
   * Sends a gate edge from a module's gate output to every gate input patched to it. voice: the channel
   * of a polyphonic gate. Each channel counts as its own source, so a mono input hears their OR.
   */
  emitGate(moduleId: string, port: string, on: boolean, t: number, voice?: number) {
    for (const c of this.cables.values()) {
      if (c.from.m !== moduleId || c.from.p !== port) continue;
      this.mods.get(c.to.m)?.receiveGate(c.to.p, on, t, voice === undefined ? c.id : `${c.id}:${voice}`, voice);
    }
  }

  /** Tells the inputs patched to an output of a gate that is left out (see AudioHost.emitSkipped). */
  emitSkipped(moduleId: string, port: string, t: number, voice?: number) {
    for (const c of this.cables.values()) if (c.from.m === moduleId && c.from.p === port) this.mods.get(c.to.m)?.receiveSkipped(c.to.p, t, voice);
  }

  /** The voltage an input will have, asked of the module patched into it (see AudioHost.sourceVolts). */
  sourceVolts(moduleId: string, port: string, voice: number, t: number): number | undefined {
    for (const c of this.cables.values()) {
      const volts = c.to.m === moduleId && c.to.p === port ? this.mods.get(c.from.m)?.plannedVolts(c.from.p, voice, t) : undefined;
      if (volts !== undefined) return volts;
    }
    return undefined;
  }

  /** A note played live on a module, for the recorder and for the keys that show it (see AudioHost.notePlayed). */
  notePlayed(moduleId: string, pitch: number, vel: number, t: number) {
    this.recorder.played(moduleId, pitch, vel, t);
    this.played.note(moduleId, pitch, vel, t);
    this.held.played(moduleId, pitch, vel);
  }
  /** A wheel moved live on a module, for the recorder (see AudioHost.wheelMoved). */
  wheelMoved(moduleId: string, kind: 'bend' | 'mod', value: number, t: number) {
    this.recorder.wheel(moduleId, kind, value, t);
    this.played.wheel(moduleId, kind, value, t);
  }

  /** An envelope has been given a note (see AudioHost.stirred). */
  stirred(moduleId: string) { this.voiceRest.stirred(moduleId); }

  /** The share of the voices that can rest which are computed now (see VoiceRest). */
  awake() { return this.voiceRest.awake(); }

  /** Computes every voice from the next sync on, heard or not: for measuring how heavy a patch can get. */
  neverRest() { this.voiceRest.enabled = false; }

  /** Lets the sound out as it is mixed, past the limiter: for a render that is limited afterwards (see limited in limiter.ts). */
  bypassLimiter() {
    this.master.disconnect(this.limiter);
    this.master.connect(this.ctx.destination);
  }

  /** For rendering the tracks of the song last synced apart from each other: each plays into two channels of the output of its own, in their order, and past the master volume. */
  separateTracks() { this.sideBySide(this.levels.map(l => l.id), 0, (bus, to) => bus.playInto(to)).connect(this.ctx.destination); }

  /**
   * For reading tracks of the song last synced while it is mixed as ever: each also plays into two channels of the output after those of the
   * mix, in the order given. Each is as loud as in the mix, before the shared effects and the group that it goes through.
   */
  copyTracks(ids: readonly string[]) {
    this.copies = new GainNode(this.ctx, { gain: this.masterDriven ?? this.masterVol });
    this.sideBySide(ids, 2, (bus, to) => bus.copyInto(to)).connect(this.copies).connect(this.ctx.destination);
  }
  /** The copies of the tracks, which follow the master volume. */
  private copies?: GainNode;

  /** One wire of many channels, on which each of these tracks has two, from channel `first` on. wire: how a strip is led there. */
  private sideBySide(ids: readonly string[], first: number, wire: (bus: TrackBus, to: AudioNode) => void): AudioNode {
    const all = new ChannelMergerNode(this.ctx, { numberOfInputs: first + 2 * ids.length });
    ids.forEach((id, i) => {
      const sides = new ChannelSplitterNode(this.ctx, { numberOfOutputs: 2 });
      sides.connect(all, 0, first + 2 * i);
      sides.connect(all, 1, first + 2 * i + 1);
      wire(this.buses.get(id)!, sides);
    });
    return all;
  }

  /** Moves the master volume to a gain. */
  private glideMaster(gain: number) { for (const n of [this.master, this.copies]) if (n) glide(n.gain, gain, this.ctx.currentTime); }

  /** The modules that play a track's notes, for playing it by hand (see TrackPlayer). */
  receivers(trackId: string) { return this.transport.receivers(trackId); }
  /** The time on the audio clock. During a restart it is where the new one begins: a time of the old clock, kept by what stops or moves the song meanwhile, would be far ahead on the new. */
  now() { return this.renewing ? 0 : this.ctx.currentTime; }
  /** The time on the audio clock of what is heard now. */
  heardTime() { return this.now() - this.speakerDelay; }
  /** The beat of the song that is heard now: a little behind the playhead where the speakers are late. */
  heardBeat() { return this.transport.beatOf(this.heardTime()); }

  /**
   * Signal strength at a jack, 0–1 (1 = 5 V peak or more): an output shows its own signal, an input the strongest
   * signal arriving on its cables or from the song (see AudioModule.fed). Other unpatched jacks read 0.
   */
  signal(moduleId: string, port: string, out: boolean) {
    return Math.min(1, (this.volts(moduleId, port, out) ?? 0) / FULL_SCALE);
  }

  /**
   * The peak voltage at a jack over the last few milliseconds, or null when nothing comes there.
   * An output reads its own signal; an input the strongest signal arriving on its cables or from the song.
   */
  volts(moduleId: string, port: string, out: boolean): number | null {
    const fed = out ? null : this.mods.get(moduleId)?.fed(port);
    let peak = fed ? strengthOf(fed) : null;
    for (const c of this.cables.values()) {
      const end = out ? c.from : c.to;
      if (end.m !== moduleId || end.p !== port) continue;
      peak = Math.max(peak ?? 0, this.peak(c.from.m, c.from.p));
      if (out) break; // every cable from an output carries the same signal
    }
    return peak;
  }

  /** The peak absolute voltage of a module output over the last few milliseconds. */
  private peak(moduleId: string, port: string) {
    const key = `${moduleId}:${port}`;
    let an = this.meters.get(key);
    if (!an) {
      const src = this.mods.get(moduleId)?.outputNode(port);
      if (!src) return 0;
      an = new AnalyserNode(this.ctx, { fftSize: METER_SIZE });
      src.connect(an);
      an.connect(this.silentSink);
      this.meters.set(key, an);
    }
    an.getFloatTimeDomainData(this.meterBuf);
    let peak = 0;
    for (const v of this.meterBuf) peak = Math.max(peak, Math.abs(v));
    return peak;
  }

  /**
   * The nodes a cable joins. A cable from a gate output into a gate input carries its gate as events
   * (see emitGate), so it has no audio connection: its voltage would otherwise trigger the input twice.
   */
  private nodes(c: Cable) {
    const a = this.mods.get(c.from.m), b = this.mods.get(c.to.m);
    const eventsOnly = !!a?.isGateOutput(c.from.p) && !!b?.isGateInput(c.to.p);
    return { b, src: eventsOnly ? undefined : a?.outputNode(c.from.p), dst: b?.inputNode(c.to.p) };
  }

  /**
   * Joins src to dst for a cable carrying `from` channels into an input taking `to`:
   * - the same count, or fewer into a polyphonic input: straight through, channel by channel;
   * - mono into a polyphonic input: copied to every voice, so one LFO or gate reaches them all;
   * - polyphonic into a mono input: the channels are summed, as a mixer would.
   * Returns every node created, the zero-delay DelayNode first.
   */
  private link(src: AudioNode, dst: AudioNode, from: number, to: number): AudioNode[] {
    const ctx = this.ctx;
    // A mono cable keeps the browser's default channel handling, so a stereo node behind a jack still passes
    const delay = from > 1
      ? new DelayNode(ctx, { maxDelayTime: 0.01, delayTime: 0, channelCount: from, channelCountMode: 'explicit', channelInterpretation: 'discrete' })
      : new DelayNode(ctx, { maxDelayTime: 0.01, delayTime: 0 });
    src.connect(delay);
    if (from === 1 && to > 1) {
      const spread = new ChannelMergerNode(ctx, { numberOfInputs: to });
      for (let i = 0; i < to; i++) delay.connect(spread, 0, i);
      spread.connect(dst);
      return [delay, spread];
    }
    if (from > 1 && to === 1) {
      const split = new ChannelSplitterNode(ctx, { numberOfOutputs: from });
      const sum = new GainNode(ctx, { channelCount: 1, channelCountMode: 'explicit' });
      delay.connect(split);
      for (let i = 0; i < from; i++) split.connect(sum, i);
      sum.connect(dst);
      return [delay, split, sum];
    }
    delay.connect(dst);
    return [delay];
  }

  private plug(c: Cable) {
    const from = this.layout.outChannels(c.from.m, c.from.p), to = this.layout.inChannels(c.to.m, c.to.p);
    this.mods.get(c.to.m)?.setInputChannels(c.to.p, to); // which may make the jack anew
    const { b, src, dst } = this.nodes(c);
    if (!b || !dst || !this.mods.has(c.from.m)) return;
    // Events-only gate cables have no nodes, but still remember their channels for the checks in sync()
    this.links.set(c.id, { nodes: src ? this.link(src, dst, from, to) : [], from, to });
    this.cables.set(c.id, c);
    b.setPatched(c.to.p, true);
    this.mods.get(c.from.m)?.setOutputPatched(c.from.p, true);
  }

  private unplug(c: Cable) {
    this.cables.delete(c.id);
    const { b, src } = this.nodes(c);
    const link = this.links.get(c.id);
    this.links.delete(c.id);
    if (link?.nodes.length) {
      for (const n of link.nodes) n.disconnect();
      if (src) try { src.disconnect(link.nodes[0]); } catch { /* the module is already gone */ }
    }
    if (![...this.cables.values()].some(x => x.from.m === c.from.m && x.from.p === c.from.p)) {
      this.mods.get(c.from.m)?.setOutputPatched(c.from.p, false);
    }
    if (!b) return;
    const still = [...this.cables.values()].some(x => x.to.m === c.to.m && x.to.p === c.to.p);
    if (!still) b.setPatched(c.to.p, false);
    // A pulled gate cable releases its notes, on every channel it carried
    const t = this.ctx.currentTime, channels = link?.from ?? 1;
    if (channels === 1) b.receiveGate(c.to.p, false, t, c.id);
    else for (let v = 0; v < channels; v++) b.receiveGate(c.to.p, false, t, `${c.id}:${v}`, v);
  }
}
