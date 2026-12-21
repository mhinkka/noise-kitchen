// TRACK IN: the notes of the track the instrument is on, as voltages, and the song's clock.
import { useRef } from 'react';
import type { AudioHost } from '../audio/AudioModule';
import { NoteModule } from '../audio/NoteModule';
import { SongFollower } from '../audio/songClock';
import { moduleColor } from '../core/moduleGroups';
import { param, polyPort, port, vibratoParam } from '../core/params';
import { MANY_VOICES, POLY_VOICES, voiceCount, voicesParam } from '../core/voiceCount';
import { barBeat } from '../core/songTime';
import type { ModuleSpec } from '../core/types';
import { usePanel, useAudio } from '../ui/context';
import { Grow, J, K, Knobs, LabeledLed, Outs, T } from '../ui/controls';
import { useRaf } from '../ui/hooks';

const MIDI_C4 = 60;
/** The polyphonic jacks, which carry all the voices on one cable. */
const POLY_JACKS = ['pv', 'pg', 'pvel'];
/** Clock ticks per beat, by the Rate knob's position. */
const RATES = [1, 2, 4, 8];

/** TRACK IN audio: pitch, gate and velocity of the track's notes, and gates that follow the song. */
export class TrackInAudio extends NoteModule {
  private readonly pitches: ConstantSourceNode[];
  private readonly gates: ConstantSourceNode[];
  private readonly vels: ConstantSourceNode[];
  private readonly song: SongFollower;
  private running = false;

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
    this.song = new SongFollower(() => host.song, id);
  }

  protected pitchVolts() { return this.pitches.map(p => p.offset); }

  protected play(i: number, note: number, vel: number | null, t: number) {
    this.pitches[i].offset.setValueAtTime((note - MIDI_C4) / 12, t);
    if (vel === null) return;
    this.vels[i].offset.setValueAtTime(vel * 10, t);
    this.gate(i, true, t);
  }

  protected stop(i: number, t: number) { this.gate(i, false, t); }

  private gate(i: number, on: boolean, t: number) { this.setGate(i, this.gates[i], i ? undefined : 'gate', on, t); }

  /** Follows the song with Clock and Run. They keep to it even when the track's sequencers do not. */
  tick(now: number) {
    const { playing } = this.host.song;
    const steps = this.song.steps(RATES[Math.round(this.params.rate)] ?? 4);
    if (playing !== this.running) {
      this.running = playing;
      // Run rises with the first clock, not before it, so a sequencer it resets starts on that clock
      if (playing) this.sendGate('run', true, this.host.song.spans[0]?.time ?? now);
      else { this.dropGate('run', now); this.dropGate('clk', now); }
    }
    for (const s of steps) {
      this.sendGate('clk', true, s.t);
      this.sendGate('clk', false, s.t + s.dur / 2);
    }
  }

  /** The playhead as bar and beat, both counted from 1. */
  place() { return barBeat(this.host.song.position(), this.host.song.beatsPerBar); }
}

function TrackInPanel() {
  const audio = useAudio<TrackInAudio>();
  const { spec } = usePanel();
  const screen = useRef<HTMLDivElement>(null);
  useRaf(() => { if (screen.current) screen.current.textContent = audio()?.place() ?? ''; });
  return <>
    <div className="ddlscreen trkinscreen" ref={screen} data-tip-title="Position" data-tip={spec.doc.extra?.place.text} />
    <Knobs cols={2}>
      <LabeledLed label="Note" get={() => (audio()?.gateOpen() ? 1 : 0)} />
      <K p="rate" size="sm" />
    </Knobs>
    <Knobs cols={2}><T p="v8" labels={['4 voices', '8 voices']} /><K p="vib" size="sm" /></Knobs>
    <Grow />
    <Outs cols={5}>
      <J p="voct" out /><J p="gate" out /><J p="vel" out /><J p="bend" out /><J p="clk" out />
      <J p="pv" out /><J p="pg" out /><J p="pvel" out /><J p="mod" out /><J p="run" out />
    </Outs>
  </>;
}

const trackin: ModuleSpec = {
  def: {
    type: 'trackin', name: 'TRACK IN', full: 'Track notes and clock', hp: 11, color: moduleColor('trackin'),
    params: [param('rate', 'Clock', 0, RATES.length - 1, 2, { step: 1, norand: true, fmt: v => '×' + (RATES[Math.round(v)] ?? 4) }), voicesParam, vibratoParam(50)],
    polyWidth: voiceCount,
    inputs: [],
    outputs: [
      port('voct', 'V/Oct', 'cv'), port('gate', 'Gate', 'gate'), port('vel', 'Vel', 'cv'),
      polyPort('pv', 'P V/O', 'cv', POLY_VOICES), polyPort('pg', 'P Gate', 'gate', POLY_VOICES), polyPort('pvel', 'P Vel', 'cv', POLY_VOICES),
      port('clk', 'Clock', 'gate'), port('run', 'Run', 'gate'), port('bend', 'Bend', 'cv'), port('mod', 'Mod', 'cv'),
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
      clk: 'Gates in time with the song while it plays, at the rate set by the Clock knob. Patch it into TURING Clk, DIV Clock or LOOPER Clock.',
      run: '10 V while the song plays. It rises with the first clock, so it can go into a Reset input to start something over each time the song starts.',
    },
    usage: [
      'For a melody, patch V/Oct into VCO V/Oct and Gate into ADSR Gate. For chords, use P V/O and P Gate instead.',
      'Patch Clock into TURING Clk and press Play in the toolbar: the melody keeps to the song.',
      'Sequencers with a Tempo knob, such as SEQ-8 and CLOCK, need no cable: they follow the song by themselves.',
    ],
    tips: [
      'Use only Clock and Run, and the track’s notes still play KEYS and MIDI-CV.',
      'Vel into a VCA CV makes harder notes louder.',
    ],
    extra: { place: { label: 'Position', text: 'Where the song is: the bar, then the beat in it.' } },
  },
  audio: TrackInAudio,
  Panel: TrackInPanel,
};

export default trackin;
