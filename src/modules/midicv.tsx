// MIDI-CV: turns a hardware MIDI keyboard into voltages, one voice or four, with pitch bend,
// mod wheel, pressure and the sustain pedal.
import { AudioHost, AudioModule } from '../audio/AudioModule';
import type { NoteReceiver, NoteSource } from '../audio/noteReceiver';
import { VoiceAllocator } from '../audio/voices';
import { param, polyPort, port, toggle } from '../core/params';
import type { ModuleSpec } from '../core/types';
import { usePanel, useAudio } from '../ui/context';
import { Grow, J, K, Knobs, Led, Outs, T } from '../ui/controls';
import { useLiveNotes } from '../ui/liveNotes';
import { useMidiInput } from '../ui/midi';
import { moduleColor } from '../core/moduleGroups';

const VOICES = [1, 2, 3, 4] as const;
const MIDI_C4 = 60;
/** How quickly the wheel, bend and pressure voltages follow their controls, in seconds. */
const CC_SMOOTH = 0.004;

/** The polyphonic jacks, which carry all four voices on one cable. */
const POLY_JACKS = ['pv', 'pg', 'pvel'];

/** MIDI-CV audio: per-voice jacks, and P jacks with all four voices on one cable. Public so the panel can pass it MIDI messages. */
export class MidiCvAudio extends AudioModule implements NoteReceiver {
  private readonly notes: ConstantSourceNode[] = [];
  private readonly vels: ConstantSourceNode[] = [];
  /** Pitch bend as V/Oct, added to every voice's pitch. */
  private readonly bendPitch: ConstantSourceNode;
  private readonly bendOut: ConstantSourceNode;
  private readonly modOut: ConstantSourceNode;
  private readonly presOut: ConstantSourceNode;
  private readonly voices: VoiceAllocator;
  private bend = 0;

  constructor(host: AudioHost, id: string, params: Record<string, number>) {
    super(host, id, params);
    this.bendPitch = this.constant(0);
    const pitches: GainNode[] = [], gates: ConstantSourceNode[] = [];
    for (const v of VOICES) {
      const pitch = this.output('v' + v, this.gain(1));
      const note = this.constant(0);
      note.connect(pitch);
      this.bendPitch.connect(pitch);
      this.notes.push(note);
      pitches.push(pitch);
      gates.push(this.gateOutput('g' + v));
      this.vels.push(this.output('vel' + v, this.constant(0)));
    }
    this.polyOutput('pv', pitches);
    this.polyGateOutput('pg', gates);
    this.polyOutput('pvel', this.vels);
    this.bendOut = this.output('bend', this.constant(0));
    this.modOut = this.output('mod', this.constant(0));
    this.presOut = this.output('pres', this.constant(0));
    this.voices = new VoiceAllocator({
      play: (i, n, vel, t) => {
        this.notes[i].offset.setValueAtTime((n - MIDI_C4) / 12, t);
        if (vel === null) return;
        this.vels[i].offset.setValueAtTime(vel * 10, t);
        this.sendGate('g' + (i + 1), true, t);
        this.sendPolyGate('pg', i, true, t);
      },
      stop: (i, t) => { this.sendGate('g' + (i + 1), false, t); this.sendPolyGate('pg', i, false, t); },
    }, params.poly >= 0.5 ? VOICES.length : 1);
  }

  /** Voices to play: four in Poly mode or while a P jack is patched, otherwise one. */
  private wantVoices() {
    return this.params.poly >= 0.5 || POLY_JACKS.some(p => this.isOutputPatched(p)) ? VOICES.length : 1;
  }

  /** Runs as many voices as wanted now. */
  private fitVoices() {
    if (this.wantVoices() !== this.voices.count) this.voices.setCount(this.wantVoices(), this.ctx.currentTime);
  }

  protected onOutputPatched(port: string) {
    if (POLY_JACKS.includes(port)) this.fitVoices();
  }

  // Notes from a track come straight in here, so the Channel setting, which is for hardware MIDI, does not filter them

  /** Starts MIDI note n with velocity 0–1. */
  noteOn(n: number, vel: number, t: number, source: NoteSource) { this.voices.noteOn(n, vel, t, source); }

  /** Releases MIDI note n. */
  noteOff(n: number, t: number, source: NoteSource) { this.voices.noteOff(n, t, source); }

  /** Releases every note of one source. */
  allOff(t = this.ctx.currentTime, source: NoteSource = 'live') { this.voices.allOff(t, source); }

  /** Lets go of everything played live, when the panel goes away. */
  release() { this.allOff(); }

  /** Handles one MIDI message from any input. */
  midi(d: Uint8Array) {
    const status = d[0], cmd = status & 0xf0, ch = (status & 0x0f) + 1;
    if (cmd < 0x80 || cmd > 0xe0) return; // system messages
    const want = Math.round(this.params.ch);
    if (want && ch !== want) return;
    this.host.resume();
    const t = this.ctx.currentTime;
    if (cmd === 0x90 && d[2] > 0) this.noteOn(d[1], d[2] / 127, t, 'live');
    else if (cmd === 0x80 || cmd === 0x90) this.noteOff(d[1], t, 'live');
    else if (cmd === 0xb0) {
      if (d[1] === 1) this.modOut.offset.setTargetAtTime(d[2] / 127 * 10, t, CC_SMOOTH);
      else if (d[1] === 64) this.voices.setSustain(d[2] >= 64, t);
      else if (d[1] === 120 || d[1] === 123) this.allOff(t);
    } else if (cmd === 0xe0) {
      this.bend = Math.max(-1, ((d[2] << 7) | d[1]) / 8192 - 1);
      this.applyBend();
    } else if (cmd === 0xd0) this.presOut.offset.setTargetAtTime(d[1] / 127 * 10, t, CC_SMOOTH);
    else if (cmd === 0xa0) this.presOut.offset.setTargetAtTime(d[2] / 127 * 10, t, CC_SMOOTH); // poly aftertouch: the latest key's
  }

  /** Whether voice i (0–3) is sounding. */
  isOn(i: number) { return this.voices.isOn(i); }

  protected onParam(k: string, v: number) {
    if (k === 'poly') this.fitVoices();
    else if (k === 'range') this.applyBend();
    else if (k === 'ch') this.allOff();
  }

  private applyBend() {
    const t = this.ctx.currentTime;
    this.bendOut.offset.setTargetAtTime(this.bend * 5, t, CC_SMOOTH);
    this.bendPitch.offset.setTargetAtTime(this.bend * this.params.range / 12, t, CC_SMOOTH);
  }
}

function MidiCvPanel() {
  const audio = useAudio<MidiCvAudio>();
  const { mod } = usePanel();
  const player = useLiveNotes(audio);
  const status = useMidiInput(d => player()?.midi(d));
  return <>
    <Knobs cols={3}>
      <T p="poly" labels={['Mono', 'Poly']} />
      <K p="ch" size="sm" />
      <K p="range" size="sm" />
    </Knobs>
    <div className="ledrow midileds" aria-label="Voices playing">
      {VOICES.map(v => <Led key={v} color="#7dff7a" get={() => (audio()?.isOn(v - 1) ? 1 : 0)} />)}
    </div>
    <p className="hint">{status}{mod.params.poly < 0.5 ? ' · Mono: voice 1' : ''}</p>
    <Grow />
    {/* One row per kind: the four voices, then their polyphonic jack */}
    <Outs cols={5}>
      {VOICES.map(v => <J key={'v' + v} p={'v' + v} out />)}<J p="pv" out />
      {VOICES.map(v => <J key={'g' + v} p={'g' + v} out />)}<J p="pg" out />
      {VOICES.map(v => <J key={'vel' + v} p={'vel' + v} out />)}<J p="pvel" out />
      <J p="bend" out /><J p="mod" out /><J p="pres" out />
    </Outs>
  </>;
}

const midicv: ModuleSpec = {
  def: {
    type: 'midicv', name: 'MIDI-CV', full: 'MIDI to CV', hp: 15, color: moduleColor('midicv'),
    params: [
      toggle('poly', 'Poly'),
      param('ch', 'Channel', 0, 16, 0, { step: 1, fmt: v => (v < 0.5 ? 'all' : String(Math.round(v))) }),
      param('range', 'Bend', 0, 12, 2, { step: 1, fmt: v => `±${Math.round(v)} st` }),
    ],
    inputs: [],
    outputs: [
      ...VOICES.map(v => port('v' + v, 'V' + v, 'cv')),
      ...VOICES.map(v => port('g' + v, 'G' + v, 'gate')),
      ...VOICES.map(v => port('vel' + v, 'Vel' + v, 'cv')),
      port('bend', 'Bend', 'cv'), port('mod', 'Mod', 'cv'), port('pres', 'Press', 'cv'),
      polyPort('pv', 'P V/O', 'cv', VOICES.length), polyPort('pg', 'P Gate', 'gate', VOICES.length), polyPort('pvel', 'P Vel', 'cv', VOICES.length),
    ],
  },
  doc: {
    purpose: 'Play the rack from a hardware MIDI keyboard, with up to four voices.',
    about: 'Plays the rack from a hardware MIDI keyboard through Web MIDI (Chrome, Edge, Firefox and Opera; not Safari). It turns notes into pitch, gate and velocity voltages for up to four voices, and the keyboard’s pitch bend, mod wheel and pressure into control voltages. Where KEYS plays from the computer keyboard and the screen, MIDI-CV is for a real instrument. The browser may ask for permission to use MIDI devices the first time.',
    params: {
      poly: 'Mono: one note at a time on voice 1, the newest key winning; letting it go returns to the key still held. Poly: each held key gets one of four voices. A new note takes the voice that has been free the longest, or the oldest note when all four are playing.',
      ch: 'The MIDI channel to listen to, 1–16, or all channels.',
      range: 'How far the pitch-bend wheel bends every voice’s V/Oct, in semitones each way.',
    },
    inputs: {},
    outputs: {
      v1: 'Pitch of voice 1, 1 V per octave with 0 V at C4, including pitch bend. In Mono mode this is the only voice.',
      v2: 'Pitch of voice 2 (Poly mode).', v3: 'Pitch of voice 3 (Poly mode).', v4: 'Pitch of voice 4 (Poly mode).',
      g1: 'Gate of voice 1: 10 V while its key is held (or the sustain pedal keeps it).',
      g2: 'Gate of voice 2.', g3: 'Gate of voice 3.', g4: 'Gate of voice 4.',
      vel1: 'Velocity of voice 1’s latest note, 0–10 V.', vel2: 'Velocity of voice 2.', vel3: 'Velocity of voice 3.', vel4: 'Velocity of voice 4.',
      bend: 'The pitch-bend wheel as a voltage, −5 to +5 V, for bending something other than pitch.',
      mod: 'The mod wheel (controller 1), 0–10 V. Patch it into a VCA that sets vibrato depth, or straight into VCF Cut.',
      pres: 'Pressure (aftertouch), 0–10 V, for keyboards that send it: press harder into a held key.',
      pv: 'Polyphonic pitch: all four voices on one thick cable, with pitch bend. Patch it into a VCO and that VCO plays four notes at once; the VCF, ADSR and VCA after it become four voices too. While a P jack is patched it plays chords even in Mono mode.',
      pg: 'Polyphonic gate: the gates of all four voices on one cable. Patch it into an ADSR Gate to give each voice its own envelope.',
      pvel: 'Polyphonic velocity: each voice’s velocity on its own channel, 0–10 V.',
    },
    usage: [
      'Connect a MIDI keyboard, then add MIDI-CV. Its status line names the devices it hears.',
      'Patch V1 (voice 1 pitch) into VCO V/Oct and G1 (its gate) into ADSR Gate, as with KEYS.',
      'For chords, patch P V/O into one VCO and P Gate into one ADSR: the thick polyphonic cables carry all four voices through the chain. Or switch to Poly and patch one chain per voice, as the MIDI poly keys preset does.',
    ],
    tips: [
      'Vel into ADSR D CV gives longer notes for harder playing; into a VCA CV it gives louder ones.',
      'The sustain pedal works in both modes.',
      'KEYS listens to MIDI too, on every channel. Remove KEYS, or set MIDI-CV to a channel KEYS’s keyboard does not use, if both would play the same notes.',
    ],
  },
  audio: MidiCvAudio,
  Panel: MidiCvPanel,
};

export default midicv;
