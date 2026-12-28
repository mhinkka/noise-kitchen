// TRACK IN: the notes of the track the instrument is on, as voltages, and the song's clock.
import type { AudioHost } from '../audio/AudioModule';
import { NoteModule } from '../audio/NoteModule';
import { PlannedVolts } from '../audio/plannedVolts';
import { SongFollower, SpanReader } from '../audio/songClock';
import { SongNotes } from '../audio/songNotes';
import { moduleColor } from '../core/moduleGroups';
import { param, polyPort, port, vibratoParam } from '../core/params';
import { MANY_VOICES, POLY_VOICES, voiceCount, voicesParam } from '../core/voiceCount';
import { CHORD_VOICES, chordToPatch } from '../core/songNotes';
import { barBeat } from '../core/songTime';
import type { ModuleSpec } from '../core/types';

const MIDI_C4 = 60;
/** The polyphonic jacks, which carry all the voices on one cable. */
const POLY_JACKS = ['pv', 'pg', 'pvel'];
/** Clock ticks per beat, by the Rate knob's position. */
const RATES = [1, 2, 4, 8];

/** How far ahead ticks are handed out while a key is held, in seconds. */
const LOOKAHEAD = 0.12;
/** How long the trigger of Reset is, in seconds. */
const TRIGGER = 0.005;
/** The voice that Root is planned under, after those of Chord. */
const ROOT = CHORD_VOICES;

/** TRACK IN audio: pitch, gate and velocity of the track's notes, gates that follow the song, and its chord. */
export class TrackInAudio extends NoteModule {
  private readonly pitches: ConstantSourceNode[];
  private readonly gates: ConstantSourceNode[];
  private readonly vels: ConstantSourceNode[];
  private readonly song: SongFollower;
  private readonly stretches: SpanReader;
  private readonly harmony: SongNotes;
  private readonly chord: ConstantSourceNode[];
  private readonly root: ConstantSourceNode;
  private readonly chordVolts = new PlannedVolts();
  /** The chords last put on the jacks, to do so again only when they change. */
  private shown = '';
  private running = false;
  /** The voices that sound, and when the next tick is due while keys alone keep the clock going. */
  private readonly sounding = new Set<number>();
  private nextTick: number | undefined;

  /** Creates the jacks. V/Oct, Gate and Vel are voice 1's. It always makes eight voices; a cable takes the channels it carries. */
  constructor(host: AudioHost, id: string, params: Record<string, number>) {
    super(host, id, params, 1, POLY_JACKS);
    const constants = () => Array.from({ length: MANY_VOICES }, () => this.constant(0));
    this.pitches = constants();
    this.gates = [this.gateOutput('gate'), ...constants().slice(1)];
    this.vels = constants();
    this.output('voct', this.pitches[0]);
    this.output('vel', this.vels[0]);
    this.polyOutput('pv', this.pitches);
    this.polyGateOutput('pg', this.gates);
    this.polyOutput('pvel', this.vels);
    this.gateOutput('clk');
    this.gateOutput('run');
    this.gateOutput('reset');
    this.chord = Array.from({ length: CHORD_VOICES }, () => this.constant(0));
    this.root = this.constant(0);
    this.polyOutput('chord', this.chord);
    this.output('root', this.root);
    this.song = new SongFollower(() => host.song, id);
    this.stretches = new SpanReader(() => host.song);
    this.harmony = new SongNotes(() => host.song);
  }

  /** Chord and Root know what they will be, as the pitches of the notes do. */
  plannedVolts(port: string, voice: number, t: number) {
    return port === 'chord' ? this.chordVolts.at(voice, t) : port === 'root' ? this.chordVolts.at(ROOT, t) : super.plannedVolts(port, voice, t);
  }

  protected pitchVolts() { return this.pitches.map(p => p.offset); }

  protected play(i: number, note: number, vel: number | null, t: number) {
    this.pitches[i].offset.setValueAtTime((note - MIDI_C4) / 12, t);
    if (vel === null) return;
    this.vels[i].offset.setValueAtTime(vel * 10, t);
    this.gate(i, true, t);
  }

  protected stop(i: number, t: number) { this.gate(i, false, t); }

  private gate(i: number, on: boolean, t: number) {
    if (on) this.sounding.add(i); else this.sounding.delete(i);
    this.setGate(i, this.gates[i], i ? undefined : 'gate', on, t);
  }

  /** Puts the chord of the song on its jacks, and the next one where it is due. */
  private followChords(now: number) {
    const { notes, next } = this.harmony.planOf(now, chordToPatch), plan = JSON.stringify([notes, next]);
    if (plan === this.shown) return;
    this.shown = plan;
    this.setChord(notes, now);
    if (next) this.setChord(next.notes, next.t);
  }

  /** The chord from time t on, in place of anything planned for later. */
  private setChord([root, ...notes]: readonly number[], t: number) {
    [...notes, root].forEach((n, i) => {
      const { offset } = i === ROOT ? this.root : this.chord[i], volts = (n - MIDI_C4) / 12;
      offset.cancelScheduledValues(t);
      offset.setValueAtTime(volts, t);
      this.chordVolts.set(i, t, volts);
    });
  }

  /** Follows the song with Clock, Reset and Run. They keep to it even when the track's sequencers do not. With the song stopped, Clock ticks at its tempo while a key is held. */
  tick(now: number) {
    const { playing } = this.host.song;
    const steps = this.song.steps(this.rate()), resets = this.stretches.next().filter(s => s.jump).map(s => s.time);
    this.followChords(now);
    if (playing !== this.running) {
      this.running = playing;
      // Run rises with the first clock, not before it, so a sequencer it resets starts on that clock
      if (playing) this.sendGate('run', true, this.host.song.spans[0]?.time ?? now);
      else { this.dropGate('run', now); this.dropGate('clk', now); }
    }
    const reset = (t: number) => { this.sendGate('reset', true, t); this.sendGate('reset', false, t + TRIGGER); };
    for (const s of steps) {
      while (resets.length && resets[0] <= s.t + 1e-6) reset(resets.shift()!); // before the clock it is for
      this.quietly(s.quiet, () => this.tickAt(s.t, s.dur));
    }
    resets.forEach(reset);
    if (playing || !this.sounding.size) { this.nextTick = undefined; return; }
    if (this.nextTick === undefined) reset(this.nextTick = now);
    if (this.nextTick < now) this.nextTick = now;
    for (const dur = 60 / this.song.bpm / this.rate(); this.nextTick < now + LOOKAHEAD; this.nextTick += dur) this.tickAt(this.nextTick, dur);
  }

  /** Ticks to the beat, by the Clock knob. */
  private rate() { return RATES[Math.round(this.params.rate)] ?? 4; }

  /** A tick of Clock, half as long as the time to the next. */
  private tickAt(t: number, dur: number) {
    this.sendGate('clk', true, t);
    this.sendGate('clk', false, t + dur / 2);
  }

  /** The playhead as bar and beat, both counted from 1. */
  place() { return barBeat(this.host.song.position(), this.host.song.bars); }
}

const trackin: ModuleSpec = {
  def: {
    type: 'trackin', name: 'TRACK IN', full: 'Track notes and clock', hp: 11, color: moduleColor('trackin'), inTime: {},
    params: [param('rate', 'Clock', 0, RATES.length - 1, 2, { step: 1, norand: true, fmt: v => '×' + (RATES[Math.round(v)] ?? 4) }), voicesParam, vibratoParam(50)],
    polyWidth: (params, port) => (port === 'chord' ? CHORD_VOICES : voiceCount(params)),
    inputs: [],
    outputs: [
      port('voct', 'V/Oct', 'cv'), port('gate', 'Gate', 'gate'), port('vel', 'Vel', 'cv'),
      polyPort('pv', 'P V/O', 'cv', POLY_VOICES), polyPort('pg', 'P Gate', 'gate', POLY_VOICES), polyPort('pvel', 'P Vel', 'cv', POLY_VOICES),
      port('clk', 'Clock', 'gate'), port('run', 'Run', 'gate'), port('bend', 'Bend', 'cv'), port('mod', 'Mod', 'cv'),
      port('reset', 'Reset', 'gate'), polyPort('chord', 'Chord', 'cv', CHORD_VOICES), port('root', 'Root', 'cv'),
    ],
  },
  doc: {
    purpose: 'Brings the track’s notes and the song’s clock into the instrument.',
    about: 'Connects an instrument to the track it is on. Its note jacks carry the notes written on the track, and Clock and Run follow the song, so modules without a tempo of their own can play in time with it. You do not need it for notes alone: a track plays the instrument’s KEYS and MIDI-CV by itself. Once a note jack here is patched, the track’s notes come only through TRACK IN, and KEYS and MIDI-CV are left for playing live.',
    params: {
      rate: 'How fast Clock ticks: once per beat (×1) up to eight times (×8). ×4 is sixteenth notes, the step rate of most sequencers.',
      v8: 'How many notes at once the P jacks carry: four, or eight for long releases and big chords, so that notes are not cut off. Every module along the thick cables then runs eight voices, which takes twice the processor time.',
      vib: 'How deep a vibrato the track’s Modulation lane adds to the pitch when it is all the way up. At zero it only moves the Mod jack.',
    },
    inputs: {},
    outputs: {
      voct: 'Pitch of the track’s notes, 1 V per octave with 0 V at C4. One note at a time, the newest winning, unless a P jack is patched; then it is voice 1.',
      gate: '10 V while a note plays. Patch it into ADSR Gate.',
      vel: 'Velocity of the latest note, 0–10 V.',
      pv: 'Polyphonic pitch: four or eight voices on one thick cable, for chords. Patch it into a VCO and that VCO, with the modules after it, plays as many notes at once.',
      pg: 'Polyphonic gate: the gates of all voices on one cable.',
      pvel: 'Polyphonic velocity: each voice’s velocity on its own channel, 0–10 V.',
      bend: 'The Pitch bend lane of the track’s clips, −5 to +5 V, where ±2 semitones reach the ends. The pitch jacks here are bent already; use this to move something else.',
      mod: 'The Modulation lane of the track’s clips, 0–10 V. Patch it into VCF Cut, or into a VCA that sets how much of something is heard.',
      clk: 'Gates in time with the song while it plays, at the rate set by the Clock knob. With the song stopped, it ticks at the song’s tempo while a key is held. Patch it into TURING Clk, DIV Clock or LOOPER Clock. Where the notes of the track run a sequencer in the instrument, it ticks only while one lasts.',
      run: '10 V while the song plays. It rises with the first clock, so it can go into a Reset input to start something over each time the song starts.',
      reset: 'A trigger as the song starts, loops or jumps, just before the clock there. Patch it into the Reset of a sequencer that Clock steps, and both begin together.',
      chord: 'The notes of the song’s chord, four voices on one thick cable, from the bass up. Patch it into VCO V/Oct and Gate into ADSR Gate: every note of the track then strikes the chord. Without chords in the song it is the first chord of its key, and C major without a key.',
      root: 'The root of the song’s chord, 1 V per octave, from C4 up to B4. Patch it into Transp of a sequencer, with its Note off, and the pattern moves with the chords.',
    },
    usage: [
      'For a melody, patch V/Oct into VCO V/Oct and Gate into ADSR Gate. For chords, use P V/O and P Gate instead.',
      'Patch Clock into TURING Clk and press Play in the toolbar: the melody keeps to the song.',
      'Sequencers with a Tempo knob, such as SEQ-8 and CLOCK, need no cable: they follow the song by themselves.',
      'Right-click an empty input of any module, or hold a finger on it, to patch it from here in one step.',
    ],
    tips: [
      'Use only Clock, Reset, Run, Chord and Root, and the track’s notes still play KEYS and MIDI-CV.',
      'Vel into a VCA CV makes harder notes louder.',
    ],
    extra: { place: { label: 'Position', text: 'Where the song is: the bar, then the beat in it.' } },
  },
  audio: TrackInAudio,
};

export default trackin;
