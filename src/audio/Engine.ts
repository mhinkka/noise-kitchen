// Web Audio engine: keeps one AudioModule per module in the patch and connects them as cabled.
import type { Cable, Patch } from '../core/types';
import { getSpec } from '../modules';
import type { AudioHost, AudioModule } from './AudioModule';

/** How often modules get a tick() for scheduling ahead, in milliseconds. */
const TICK_MS = 25;
/** Samples per signal-level reading (about 5 ms). */
const METER_SIZE = 256;
/** The voltage shown as full signal strength: a full-scale audio signal. */
const FULL_SCALE = 5;

const sameEnds = (a: Cable, b?: Cable) =>
  !!b && a.from.m === b.from.m && a.from.p === b.from.p && a.to.m === b.to.m && a.to.p === b.to.p;

/** The audio engine. sync() makes the running audio graph match a patch. */
export class Engine implements AudioHost {
  /** The browser audio context. */
  readonly ctx: AudioContext;
  /** The master limiter; AUDIO modules connect here. */
  readonly speakers: AudioNode;
  /** Silent destination for analysers. */
  readonly silentSink: AudioNode;
  private readonly mods = new Map<string, AudioModule>();
  private readonly cables = new Map<string, Cable>();
  /**
   * The DelayNode each audio cable runs through. Its delay is 0, which adds nothing, except where
   * cables form a loop: there the browser delays it by one block, as Web Audio requires. Without it
   * Firefox silences every module in a loop, such as FUNC triggering itself.
   */
  private readonly links = new Map<string, DelayNode>();
  /** Analysers on patched outputs, keyed "module:port", created when first read. */
  private readonly meters = new Map<string, AnalyserNode>();
  private readonly meterBuf = new Float32Array(METER_SIZE);

  /** Creates the audio context and output chain, and starts the module clock. */
  constructor() {
    const ctx = (this.ctx = new AudioContext({ latencyHint: 'interactive' }));
    const lim = new DynamicsCompressorNode(ctx, { threshold: -4, knee: 2, ratio: 20, attack: 0.002, release: 0.12 });
    lim.connect(ctx.destination);
    this.speakers = lim;
    const sink = new GainNode(ctx, { gain: 0 });
    sink.connect(ctx.destination);
    this.silentSink = sink;
    window.setInterval(() => {
      if (this.ctx.state !== 'running') return;
      const now = this.ctx.currentTime;
      for (const m of this.mods.values()) { m.scanGates(now); m.tick(now); }
    }, TICK_MS);
  }

  /** Calls cb whenever audio starts or stops. Returns a function that stops listening. */
  readonly subscribe = (cb: () => void) => {
    this.ctx.addEventListener('statechange', cb);
    return () => this.ctx.removeEventListener('statechange', cb);
  };

  /** Whether audio is running (not suspended by the browser). */
  readonly isRunning = () => this.ctx.state === 'running';

  /** Whether the user switched audio off with the Audio button. */
  readonly isOff = () => this.off;
  private off = false;

  /** Starts audio if the browser has it suspended (browsers need a user gesture first), unless the user switched it off. */
  resume() { if (!this.off && this.ctx.state !== 'running') this.ctx.resume().catch(() => {}); }

  /** Switches all sound on or off (off suspends the audio context, so nothing is computed either). */
  setOn(on: boolean) {
    this.off = !on;
    if (on) this.resume();
    else this.ctx.suspend().catch(() => {});
  }

  /** The running audio module with the given id, cast to its class. */
  get<T extends AudioModule>(id: string) { return this.mods.get(id) as T | undefined; }

  /** Adds, removes, updates and re-cables audio modules so they match the patch. */
  sync(p: Patch) {
    const ids = new Set(p.modules.map(m => m.id));
    const want = new Map(p.cables.map(c => [c.id, c]));
    for (const c of [...this.cables.values()]) if (!sameEnds(c, want.get(c.id))) this.unplug(c);
    for (const [id, m] of [...this.mods]) if (!ids.has(id)) { m.destroy(); this.mods.delete(id); }
    for (const [key, an] of [...this.meters]) if (!ids.has(key.slice(0, key.indexOf(':')))) { an.disconnect(); this.meters.delete(key); }
    for (const ms of p.modules) {
      let m = this.mods.get(ms.id);
      if (!m) {
        m = new (getSpec(ms.type).audio)(this, ms.id, ms.params);
        m.init();
        this.mods.set(ms.id, m);
      }
      m.update(ms);
    }
    for (const c of p.cables) if (!this.cables.has(c.id)) this.plug(c);
  }

  /** Sends a gate edge from a module's gate output to every gate input patched to it. */
  emitGate(moduleId: string, port: string, on: boolean, t: number) {
    for (const c of this.cables.values())
      if (c.from.m === moduleId && c.from.p === port) this.mods.get(c.to.m)?.receiveGate(c.to.p, on, t, c.id);
  }

  /**
   * Signal strength at a jack, 0–1 (1 = 5 V peak or more), for patched jacks only: an output shows
   * its own signal, an input the strongest signal arriving on its cables. Unpatched jacks read 0.
   */
  signal(moduleId: string, port: string, out: boolean) {
    let peak = 0;
    for (const c of this.cables.values()) {
      const end = out ? c.from : c.to;
      if (end.m !== moduleId || end.p !== port) continue;
      peak = Math.max(peak, this.peak(c.from.m, c.from.p));
      if (out) break; // every cable from an output carries the same signal
    }
    return Math.min(1, peak / FULL_SCALE);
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

  private plug(c: Cable) {
    const { b, src, dst } = this.nodes(c);
    if (!b || !dst || !this.mods.has(c.from.m)) return;
    if (src) {
      const link = new DelayNode(this.ctx, { maxDelayTime: 0.01, delayTime: 0 });
      src.connect(link).connect(dst);
      this.links.set(c.id, link);
    }
    this.cables.set(c.id, c);
    b.setPatched(c.to.p, true);
    this.mods.get(c.from.m)?.setOutputPatched(c.from.p, true);
  }

  private unplug(c: Cable) {
    this.cables.delete(c.id);
    const { b, src } = this.nodes(c);
    const link = this.links.get(c.id);
    if (link) {
      this.links.delete(c.id);
      link.disconnect();
      if (src) try { src.disconnect(link); } catch { /* the module is already gone */ }
    }
    if (![...this.cables.values()].some(x => x.from.m === c.from.m && x.from.p === c.from.p)) {
      this.mods.get(c.from.m)?.setOutputPatched(c.from.p, false);
    }
    if (!b) return;
    const still = [...this.cables.values()].some(x => x.to.m === c.to.m && x.to.p === c.to.p);
    if (!still) b.setPatched(c.to.p, false);
    b.receiveGate(c.to.p, false, this.ctx.currentTime, c.id); // a pulled gate cable releases its note
  }
}
