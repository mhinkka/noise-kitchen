// The MIDI ports of the browser, in one place: asks for access once, knows which are listened to, hands every message to
// those who play from it (Observer), and sends the song's tempo to those that want it. ui/midi.ts has the app's one instance and the React hooks.
import { deviceFor, type MidiDevice } from '../core/midiDevices';
import type { TaughtPad } from '../core/midiDevices/taughtPads';
import { CC, isChannelMessage, isNoteOff, isNoteOn, MIDI, midiKind } from '../core/midiMessage';

/** Whether MIDI can be used: not in this browser, not asked for yet, being asked, refused, or open. */
export type MidiState = 'none' | 'idle' | 'asking' | 'refused' | 'open';
/** A connected port. on: whether it is listened to, or for one that takes messages, whether the tempo is sent to it. */
export interface MidiPort { id: string; device: MidiDevice; on: boolean }
/** What there is now. ports: what can be played from; outs: what the tempo can be sent to. */
export interface MidiStatus {
  state: MidiState; ports: readonly MidiPort[]; outs: readonly MidiPort[];
  /** Whether the browser also lets messages of a maker's own (SysEx) through, which a display takes. */
  full: boolean;
}

/** Whether two lists of ports are the same. */
const same = (a: readonly MidiPort[], b: readonly MidiPort[]) =>
  a.length === b.length && a.every((p, i) => p.id === b[i].id && p.on === b[i].on && p.device === b[i].device);

/** Plays a message. */
export type MidiListener = (data: Uint8Array, device: MidiDevice) => void;

/** Messages that keep other devices in time (see audio/midiClock.ts). */
const TICK = 0xf8, START = 0xfa, CONTINUE = 0xfb, STOP = 0xfc;
/** Without a tick for this long, in ms, a device may have taken the tempo as gone. Even at the slowest tempo ticks come far closer. */
const GAP = 500;

/** What the ports need from the browser and the settings. */
export interface MidiSource {
  /** Asks for access, with full also for messages of a maker's own; undefined where there is no Web MIDI. */
  request?: (full: boolean) => Promise<MIDIAccess>;
  /** Whether that access has been allowed before, so that asking again shows no question. */
  allowed(full: boolean): Promise<boolean>;
  /** Whether the user wants something that takes full access. */
  wantsFull(): boolean;
  /** The user's choices of ports, by name, for playing from them and for sending to them. A port not there is up to its device. */
  choices(): { ins: Record<string, boolean>; outs: Record<string, boolean> };
  /** The pads the user has taught of a device, by the name of its port: the same list until they are taught anew. */
  taught?(port: string): readonly TaughtPad[] | undefined;
  /** Calls cb whenever the choices or the pads taught may have changed. */
  onChoices(cb: () => void): void;
}

/** A port with its handler, and the keys and pedals held on it, so that they can be let go of when it goes. */
interface Bound { device: MidiDevice; input: MIDIInput; on: boolean; held: Map<string, Uint8Array>; hear(e: Event): void }

export class MidiPorts {
  private current: MidiStatus;
  private access?: MIDIAccess;
  private readonly bound = new Map<MIDIInput, Bound>();
  private readonly watchers = new Set<() => void>();
  private readonly listeners = new Set<MidiListener>();
  private readonly firstClaims = new Set<(data: Uint8Array, device: MidiDevice) => boolean>();
  private readonly claims = new Set<(data: Uint8Array, device: MidiDevice) => boolean>();
  /** The ports whose device waits for a start and has had one, each with the time of its last message. */
  private readonly started = new Map<string, number>();
  private readonly monitors = new Set<(data: Uint8Array, port: MidiPort) => void>();

  constructor(private readonly source: MidiSource) { this.current = { state: source.request ? 'idle' : 'none', ports: [], outs: [], full: false }; }

  /** The state and the ports: the same object until they change. */
  readonly status = () => this.current;
  /** Calls cb when the state or the ports change. Returns a function that stops it. */
  readonly subscribe = (cb: () => void) => this.add(this.watchers, cb);

  /** Hears every message of the ports that are on, and asks for access if need be, or with ask off only uses what is allowed already. Returns a function that stops it. */
  listen(cb: MidiListener, ask = true) {
    void (ask ? this.open() : this.openIfAllowed());
    return this.add(this.listeners, cb);
  }
  /** Sees every message before the listeners, who do not get those it returns true for. It does not ask for access. first: before all others that do so, as for choosing a pad by striking it. */
  claim(cb: (data: Uint8Array, device: MidiDevice) => boolean, first = false) {
    void this.openIfAllowed();
    return this.add(first ? this.firstClaims : this.claims, cb);
  }
  /** Sees every message of every port, for showing them. */
  monitor(cb: (data: Uint8Array, port: MidiPort) => void) { return this.add(this.monitors, cb); }

  /** Asks for access, unless there is an answer already. again: also after a refusal; quiet: ask for nothing more than what shows no question. */
  async open(again = false, quiet = false) {
    if (!this.source.request || !(this.current.state === 'idle' || (again && this.current.state === 'refused'))) return;
    this.set({ state: 'asking' });
    // Where a question comes anyway, it is the one for all that the user has switched on. Firefox says of every access that it would have to ask, even of one it
    // then gives, so that waiting for it to be allowed would leave the display and the lights off after each reload
    if (this.source.wantsFull() && (!quiet || await this.source.allowed(true)) && await this.openFull()) return;
    try { this.use(await this.source.request(false)); } catch { this.set({ state: 'refused' }); }
  }
  /** Asks for full access, in place of what there is, which stays if the answer is no. Returns whether it is there. */
  async openFull(): Promise<boolean> {
    if (this.current.full) return true;
    if (!this.source.request) return false;
    try { this.use(await this.source.request(true)); } catch { /* refused */ }
    return this.current.full;
  }
  /** Opens the inputs if that shows no question. */
  async openIfAllowed() { if (this.current.state === 'idle' && await this.source.allowed(false)) await this.open(false, true); }

  /** Plays through an access from now on. */
  private use(access: MIDIAccess) {
    if (this.access) this.access.removeEventListener('statechange', this.refresh);
    else this.source.onChoices(this.refresh);
    this.access = access;
    access.addEventListener('statechange', this.refresh);
    this.set({ state: 'open', full: access.sysexEnabled });
    this.refresh();
  }

  /** Looks again at which ports there are and which are on: after a device came or went, or a setting changed. */
  readonly refresh = () => {
    if (!this.access) return;
    const { ins, outs: chosen } = this.source.choices(), ports: MidiPort[] = [], here = new Set<MIDIInput>();
    this.access.inputs.forEach(input => {
      if (input.state === 'disconnected') return;
      here.add(input);
      const b = this.bound.get(input) ?? this.bind(input);
      const taught = this.source.taught?.(b.device.port);
      if (!b.device.known && b.device.taught !== taught) {
        this.letGo(b);
        b.device = deviceFor(b.device.port, taught);
      }
      const on = ins[b.device.port] ?? b.device.listens;
      if (b.on && !on) this.letGo(b);
      b.on = on;
      ports.push({ id: input.id, device: b.device, on });
    });
    for (const [input, b] of this.bound) {
      if (here.has(input)) continue;
      this.letGo(b);
      input.removeEventListener('midimessage', b.hear);
      this.bound.delete(input);
    }
    const outs: MidiPort[] = [];
    this.access.outputs.forEach(o => {
      if (o.state === 'disconnected') return;
      const device = this.current.outs.find(p => p.id === o.id)?.device ?? deviceFor(o.name || 'MIDI output');
      outs.push({ id: o.id, device, on: chosen[device.port] ?? device.followsClock });
    });
    // One that comes back, or is switched on again, has to be told anew
    for (const id of this.started.keys()) if (!outs.some(p => p.id === id && p.on)) this.started.delete(id);
    if (!same(ports, this.current.ports) || !same(outs, this.current.outs)) this.set({ ports, outs });
  };

  /** Sends a message to every port that is on for it, at a time in ms on the page's clock. */
  readonly send = (message: number[], at: number) => {
    const [kind] = message;
    for (const { id, on, device } of this.current.outs) {
      const out = on ? this.access?.outputs.get(id) : undefined;
      if (!out) continue;
      if (device.waitsForStart) {
        // It is never told to stop: a start right after that could overtake it, as times on the page's clock are not exact, and leave it silent
        if (kind === STOP) continue;
        const last = this.started.get(id);
        if (kind === TICK && (last === undefined || at - last > GAP)) out.send([START], at);
        if (kind === TICK || kind === START || kind === CONTINUE) this.started.set(id, at);
      }
      out.send(message, at);
    }
  };

  /** Sends every device that can show something the messages `of` gives for it, now. Does nothing without full access. */
  show(of: (device: MidiDevice) => number[][]) {
    if (!this.current.full) return;
    for (const { id, device } of this.current.outs) if (device.shows) for (const m of of(device)) this.access?.outputs.get(id)?.send(m);
  }

  private bind(input: MIDIInput): Bound {
    const port = input.name || 'MIDI input', device = deviceFor(port, this.source.taught?.(port));
    const b: Bound = { device, input, on: false, held: new Map(), hear: e => { const d = (e as MIDIMessageEvent).data; if (d && isChannelMessage(d)) this.hear(b, d); } };
    this.bound.set(input, b);
    input.addEventListener('midimessage', b.hear);
    // Not every browser opens a port because someone listens to it
    void input.open?.().catch(() => { /* another program holds it */ });
    return b;
  }

  private hear(b: Bound, d: Uint8Array) {
    this.monitors.forEach(cb => cb(d, { id: b.input.id, device: b.device, on: b.on }));
    if (!b.on) return;
    const pedal = midiKind(d) === MIDI.control && d[1] === CC.sustain;
    if (isNoteOn(d)) b.held.set(`${d[0] & 15}:${d[1]}`, Uint8Array.of(MIDI.noteOff | (d[0] & 15), d[1], 0));
    else if (isNoteOff(d)) b.held.delete(`${d[0] & 15}:${d[1]}`);
    else if (pedal && d[2] >= 64) b.held.set(`pedal${d[0]}`, Uint8Array.of(d[0], CC.sustain, 0));
    else if (pedal) b.held.delete(`pedal${d[0]}`);
    this.deliver(d, b.device);
  }

  /** Hands a message on to those who play from it. */
  private deliver(d: Uint8Array, device: MidiDevice) {
    for (const claim of [...this.firstClaims, ...this.claims]) if (claim(d, device)) return;
    this.listeners.forEach(cb => cb(d, device));
  }

  /** Releases what is held on a port that will send no releases itself. */
  private letGo(b: Bound) {
    const held = [...b.held.values()];
    b.held.clear();
    for (const d of held) this.deliver(d, b.device);
  }

  private set(change: Partial<MidiStatus>) {
    this.current = { ...this.current, ...change };
    this.watchers.forEach(cb => cb());
  }
  private add<T>(to: Set<T>, cb: T) {
    to.add(cb);
    return () => { to.delete(cb); };
  }
}
