// ARP: arpeggiator. Plays the notes of a chord one after another, in time with the song or a clock.
import { PlannedVolts } from '../audio/plannedVolts';
import { type AudioHost, AudioModule } from '../audio/AudioModule';
import { SongFollower } from '../audio/songClock';
import { ARP_MODES, arpRound, ChordKeys, type ChordNote } from '../core/arpeggio';
import { clamp, param, port, tempoParam, toggle } from '../core/params';
import type { GridStep } from '../core/songTime';
import type { ModuleSpec } from '../core/types';
import { useAudio } from '../ui/context';
import { Grow, Ins, J, K, Knobs, LabeledLed, Outs, PortRow, T } from '../ui/controls';
import { TempoK } from '../ui/tempoKnob';
import { moduleColor } from '../core/moduleGroups';

/** The speeds: steps to the beat, and the note each step is. */
const RATES: [perBeat: number, label: string][] = [[1, '1/4'], [2, '1/8'], [3, '1/8 triplet'], [4, '1/16'], [6, '1/16 triplet'], [8, '1/32']];
/**
 * How far ahead of the audio clock steps are played, in seconds: less than the sequencers and the song look ahead, so that
 * the notes of a step are known by then, and little enough that keys feel quick.
 */
const LOOKAHEAD = 0.06;
/** How long the gate is low between two notes at least, in seconds. */
const GAP = 0.002;
/** Clock pulses further apart than this say nothing about the speed, in seconds. */
const SLOWEST = 3;

/** Arpeggiator audio: a pitch and a gate, scheduled ahead on the audio clock. Public so the panel can show the gate. */
export class ArpAudio extends AudioModule {
  private readonly pitch: ConstantSourceNode;
  private readonly pitchIn: AnalyserNode;
  private readonly probe = new Float32Array(1);
  private readonly keys = new ChordKeys();
  private readonly song: SongFollower;
  /** The place in the round of the next step, and the chord it is a round of. */
  private place = 0;
  private chord = 0;
  /** The last pitch played, which Random does not play again at once. */
  private last = 0;
  /** When the next step of its own tempo is due. */
  private next = 0;
  /** Steps of the song still too far ahead to play. */
  private waiting: GridStep[] = [];
  /** Whether the song ran it at the last tick. */
  private withSong = false;
  private clockAt = -Infinity;
  private readonly planned = new PlannedVolts();
  /** When the last step began and its gate ends. */
  private sounding = { from: -Infinity, to: -Infinity };

  /** Creates the jacks. */
  constructor(host: AudioHost, id: string, params: Record<string, number>) {
    super(host, id, params);
    this.pitchIn = this.analyser(this.input('pv'), 32);
    this.gateInput('pg', () => { /* read with its voice, in receiveGate */ });
    this.gateInput('clk', (on, t) => { if (on) this.clock(Math.max(t, this.ctx.currentTime)); });
    this.gateInput('reset', on => { if (on) this.place = 0; });
    this.pitch = this.output('voct', this.constant(0));
    this.gateOutput('gate');
    this.song = new SongFollower(() => host.song, id);
  }

  plannedVolts(port: string, _voice: number, t: number) { return port === 'voct' ? this.planned.at(0, t) : undefined; }

  /** Whether the gate is high now. */
  gateOpen() { const now = this.ctx.currentTime; return now >= this.sounding.from && now < this.sounding.to; }

  /** Takes the edges of P Gate by voice, as each is a key of its own. */
  receiveGate(port: string, on: boolean, t: number, source = 'panel', voice?: number) {
    super.receiveGate(port, on, t, source, voice);
    if (port !== 'pg') return;
    if (on) this.press(source, voice, t); else this.release(source, t);
  }

  private press(key: string, voice: number | undefined, t: number) {
    const now = this.ctx.currentTime, at = Math.max(t, now), idle = !this.keys.at(at, this.hold).length;
    this.keys.press(key, voice, at);
    if (!idle) return;
    this.next = at;
    // A key played live is heard at once, not at the next tick
    if (at <= now + GAP && this.runs(now) === 'free') this.runFree(now);
  }

  private release(key: string, t: number) {
    this.keys.release(key, t);
    // With no key left, what was scheduled after that is not played
    if (this.sounding.from > t && !this.keys.at(t, this.hold).length) this.quiet(t);
  }

  private get hold() { return this.params.hold >= 0.5; }
  private get perBeat() { return RATES[clamp(Math.round(this.params.rate), 0, RATES.length - 1)][0]; }

  /** What runs the steps now: a clock patched in, the song, its own tempo while there is a chord, or nothing. */
  private runs(now: number) {
    if (this.isPatched('clk')) return 'clock';
    return this.song.mode(this.host.song.playing || this.keys.at(now, this.hold).length > 0);
  }

  /** Plays the steps that fall due. */
  tick(now: number) {
    const by = this.runs(now), withSong = by === 'song';
    if (this.withSong && !withSong) {
      // The song stopped: a chord it held must not go on by itself
      this.waiting = [];
      this.keys.forget();
      if (this.sounding.to > now) this.quiet(now);
    }
    this.withSong = withSong;
    if (by === 'free') this.runFree(now);
    if (!withSong) return;
    this.waiting.push(...this.song.steps(this.perBeat));
    while (this.waiting.length && this.waiting[0].t < now + LOOKAHEAD) {
      const s = this.waiting.shift()!;
      this.step(s.t, s.dur);
    }
  }

  /** Steps at its own tempo, the first with the chord's first key. */
  private runFree(now: number) {
    const dur = 60 / clamp(this.params.bpm, 10, 1000) / this.perBeat;
    if (this.next < now) this.next = now;
    while (this.next < now + LOOKAHEAD && this.step(this.next, dur)) this.next += dur;
  }

  /** A pulse of the clock patched in. The time since the last one says how long a step is. */
  private clock(t: number) {
    const dur = t - this.clockAt;
    this.clockAt = t;
    this.step(t, dur > 0 && dur < SLOWEST ? dur : 60 / clamp(this.params.bpm, 10, 1000) / this.perBeat);
  }

  /** Plays the next note of the chord at time t, for a step of dur seconds. Returns false if there is no chord. */
  private step(t: number, dur: number): boolean {
    const notes = this.keys.at(t, this.hold), chord = [...new Set(notes.flatMap(n => this.voltsOf(n, t) ?? []))];
    if (!chord.length) { this.place = 0; return false; }
    if (notes[0].chord !== this.chord) { this.chord = notes[0].chord; this.place = 0; }
    const mode = ARP_MODES[clamp(Math.round(this.params.mode), 0, ARP_MODES.length - 1)], round = arpRound(chord, mode, Math.round(this.params.oct));
    if (mode === 'Random') {
      const others = round.filter(v => v !== this.last), from = others.length ? others : round;
      this.last = from[Math.floor(Math.random() * from.length)];
    } else this.last = round[this.place++ % round.length];
    const to = t + clamp(dur * this.params.len, GAP, Math.max(GAP, dur - GAP));
    this.pitch.offset.setValueAtTime(this.last, t);
    this.planned.set(0, t, this.last);
    this.sendGate('gate', true, t);
    this.sendGate('gate', false, to);
    this.sounding = { from: t, to };
    return true;
  }

  /** The pitch of a note of the chord: what its module says it plays, or else, on a cable with one voice, the voltage there once the note has begun. */
  private voltsOf(n: ChordNote, t: number): number | undefined {
    const now = this.ctx.currentTime;
    if (n.off <= t && n.volts !== undefined) return n.volts; // held: its voice may play something else by now
    const planned = this.host.sourceVolts(this.id, 'pv', n.voice ?? 0, Math.min(t, n.off));
    if (planned !== undefined) n.volts = planned;
    else if (n.voice === undefined && now > n.on + GAP) {
      this.pitchIn.getFloatTimeDomainData(this.probe);
      n.volts = this.probe[0];
    }
    return n.volts;
  }

  /** Silence from time t on, whatever was scheduled. */
  private quiet(t: number) {
    this.pitch.offset.cancelScheduledValues(t);
    this.dropGate('gate', t);
    this.sounding = { ...this.sounding, to: t };
  }
}

function ArpPanel() {
  const audio = useAudio<ArpAudio>();
  return <>
    <Knobs cols={2}><K p="mode" /><K p="rate" /></Knobs>
    <Knobs cols={3}><K p="oct" size="sm" /><K p="len" size="sm" /><TempoK size="sm" clock="clk" /></Knobs>
    <Knobs cols={2}><T p="hold" /><LabeledLed label="Gate" get={() => (audio()?.gateOpen() ? 1 : 0)} /></Knobs>
    <Grow />
    <PortRow><Ins cols={2}><J p="pv" /><J p="pg" /><J p="clk" /><J p="reset" /></Ins><Outs cols={1}><J p="voct" out /><J p="gate" out /></Outs></PortRow>
  </>;
}

const arp: ModuleSpec = {
  def: {
    type: 'arp', name: 'ARP', full: 'Arpeggiator', hp: 11, color: moduleColor('arp'),
    params: [
      param('mode', 'Mode', 0, ARP_MODES.length - 1, 0, { step: 1, fmt: v => ARP_MODES[Math.round(v)] }),
      param('rate', 'Rate', 0, RATES.length - 1, 3, { step: 1, fmt: v => RATES[Math.round(v)][1] }),
      param('oct', 'Octaves', 1, 4, 1, { step: 1, fmt: v => String(Math.round(v)) }),
      param('len', 'Length', 0.05, 1, 0.5),
      tempoParam(40, 240, 120),
      toggle('hold', 'Hold'),
    ],
    inputs: [port('pv', 'P V/O', 'cv'), port('pg', 'P Gate', 'gate'), port('clk', 'Clk', 'gate'), port('reset', 'Reset', 'gate')],
    outputs: [port('voct', 'V/Oct', 'cv'), port('gate', 'Gate', 'gate')],
  },
  doc: {
    purpose: 'Plays the notes of a chord one after another.',
    about: 'An arpeggiator. Hold a chord, and it plays the chord’s notes one at a time, over and over, in the order you choose and over as many octaves as you like. Patch the P jacks of KEYS, MIDI-CV or TRACK IN into it, so that it hears every note of the chord. While the song plays it keeps in time with it, swing included; otherwise it runs at its own Tempo and starts with your first key.',
    params: {
      mode: 'The order of the notes. Up goes from the lowest to the highest and starts over, Down the other way, Up-down there and back. As played keeps the order you pressed the keys in. Random picks any of them, but never the same one twice in a row.',
      rate: 'How long a step is, as a note: 1/4 is one to the beat, 1/16 four. Triplets put three steps where there were two. Ignored while Clk is patched.',
      oct: 'Over how many octaves the chord is played. At 2 it is played again an octave higher before it starts over.',
      len: 'How much of each step the gate is high: short and plucky, or long and flowing.',
      bpm: 'Its tempo while the song is not playing. While the song plays it keeps to the song’s tempo. Ignored while Clk is patched.',
      hold: 'Keeps playing the chord after you let go of the keys, until you press the next one. A chord held this way ends when the song stops.',
    },
    inputs: {
      pv: 'The pitches of the chord, on a thick cable from P V/O of KEYS, MIDI-CV or TRACK IN. Patch it straight from there, as another module between would hide the notes. An ordinary pitch cable, such as SEQ-8’s, works as a chord of one note.',
      pg: 'The gates of the chord, from P Gate of the same module.',
      clk: 'Plays the next note at every pulse, in place of Rate and Tempo. EUCLID or TRIGS here makes a rhythm of it.',
      reset: 'Starts the round over at the next step.',
    },
    outputs: {
      voct: 'The pitch of the note playing, 1 V per octave. It is an ordinary cable: one voice is enough.',
      gate: 'High for each note, as long as Length says.',
    },
    usage: [
      'Patch P V/O and P Gate of KEYS into it, V/Oct into a VCO and Gate into an ADSR, and hold three keys.',
      'On a track, write long chords in the piano roll and let ARP play them.',
      'Patch an output of EUCLID into Clk for an uneven rhythm.',
    ],
    tips: [
      'With Hold on you have both hands free for the knobs.',
      'Turn Octaves up and let a DELAY fill the gaps.',
    ],
  },
  audio: ArpAudio,
  Panel: ArpPanel,
};

export default arp;
