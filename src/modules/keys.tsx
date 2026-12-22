// KEYS: monophonic keyboard controller (computer keys, mouse and MIDI).
import { useEffect, useRef, useState } from 'react';
import { keyLabel, useComputerKeys } from '../ui/computerKeys';
import { useLiveNotes } from '../ui/liveNotes';
import { useMidiInput } from '../ui/midi';
import type { AudioHost } from '../audio/AudioModule';
import { NoteModule } from '../audio/NoteModule';
import { clamp, noteName, param, polyPort, port, sec, toggle, vibratoParam } from '../core/params';
import type { ModuleSpec } from '../core/types';
import { usePanel, useAudio } from '../ui/context';
import { Grow, J, K, Knobs, LabeledLed, Outs, T } from '../ui/controls';
import { useLatest } from '../ui/hooks';
import { soundOn } from '../ui/soundOn';
import { moduleColor } from '../core/moduleGroups';
import { MANY_VOICES, POLY_VOICES, voiceCount, voicesParam } from '../core/voiceCount';
import { changedKnob } from '../core/undoLabels';

/** MIDI note number of C4, the note at 0 V. */
const MIDI_C4 = 60;

/** Pitch and gate jacks of each of the first four voices; voice 1 uses the main V/Oct and Gate. */
export const voicePorts = (i: number) => (i ? { voct: 'v' + (i + 1), gate: 'g' + (i + 1) } : { voct: 'voct', gate: 'gate' });

/** The polyphonic jacks, which carry all the voices on one cable. */
const POLY_JACKS = ['pv', 'pg', 'pvel'];

/**
 * Keyboard audio: pitch, gate and velocity voltages, for one voice or several. The first four have their own jacks,
 * and the P jacks carry them all on one polyphonic cable. It always makes eight; a cable takes the channels it carries. Public so its panel can play notes.
 */
export class KeysAudio extends NoteModule {
  private readonly pitches: ConstantSourceNode[] = [];
  private readonly gates: ConstantSourceNode[] = [];
  /** The velocity of the newest note, and of each voice's. */
  private readonly velocity: ConstantSourceNode;
  private readonly velocities: ConstantSourceNode[];

  /** Creates the V/Oct, Gate and Vel outputs, and the pitch and gate of voices 2–4. */
  constructor(host: AudioHost, id: string, params: Record<string, number>) {
    super(host, id, params, POLY_VOICES, POLY_JACKS);
    for (let i = 0; i < MANY_VOICES; i++) {
      const ports = i < POLY_VOICES ? voicePorts(i) : null;
      this.pitches.push(ports ? this.output(ports.voct, this.constant(0)) : this.constant(0));
      this.gates.push(ports ? this.gateOutput(ports.gate) : this.constant(0));
    }
    this.velocity = this.output('vel', this.constant(0));
    this.velocities = this.pitches.map(() => this.constant(0));
    this.polyOutput('pv', this.pitches);
    this.polyGateOutput('pg', this.gates);
    this.polyOutput('pvel', this.velocities);
  }

  protected play(v: number, n: number, vel: number | null, t: number) {
    this.setPitch(v, n, t);
    if (vel === null) return;
    this.velocity.offset.setValueAtTime(vel * 10, t);
    this.velocities[v].offset.setValueAtTime(vel * 10, t);
    this.gate(v, true, t);
  }

  protected pitchVolts() { return this.pitches.map(p => p.offset); }

  protected stop(v: number, t: number) { this.gate(v, false, t); }

  private gate(v: number, on: boolean, t: number) { this.setGate(v, this.gates[v], v < POLY_VOICES ? voicePorts(v).gate : undefined, on, t); }

  private setPitch(i: number, n: number, t: number) {
    const v = (n - MIDI_C4) / 12, p = this.pitches[i].offset, glide = this.params.glide;
    p.cancelScheduledValues(t);
    if (glide > 0.002) p.setTargetAtTime(v, t, glide / 3); else p.setValueAtTime(v, t);
  }
}

const WHITE = [0, 2, 4, 5, 7, 9, 11];
const OCTAVES = 2;

/** Semitone offsets of the on-screen white keys, and of the black keys with the white key they follow. */
function layout() {
  const whites: number[] = [], blacks: [number, number][] = [];
  for (let o = 0; o < OCTAVES; o++) WHITE.forEach(s => whites.push(o * 12 + s));
  whites.push(OCTAVES * 12);
  whites.forEach((s, i) => { if (s < OCTAVES * 12 && ![4, 11].includes(s % 12)) blacks.push([s + 1, i]); });
  return { whites, blacks };
}
const { whites: WHITES, blacks: BLACKS } = layout();

function KeysPanel() {
  const { mod, spec, a } = usePanel();
  const audio = useAudio<KeysAudio>();
  const player = useLiveNotes(audio, ['keys', 'midi']);
  const [down, setDown] = useState<Set<number>>(new Set());
  const base = MIDI_C4 + mod.params.oct * 12;
  const ptr = useRef<number | null>(null);

  const on = (n: number, vel = 0.8) => { player()?.noteOn(n, vel); setDown(s => new Set(s).add(n)); };
  const off = (n: number) => { audio()?.noteOff(n); setDown(s => { const c = new Set(s); c.delete(n); return c; }); };
  const offRef = useLatest(off);

  useComputerKeys(base, on, off, d => { a.begin(changedKnob(mod, 'oct')); a.setParam(mod.id, 'oct', clamp(mod.params.oct + d, -3, 3)); });
  const midi = useMidiInput(d => {
    const cmd = d[0] & 0xf0;
    if (audio()?.wheels(d)) return;
    if (cmd === 0x90 && d[2] > 0) on(d[1], d[2] / 127);
    else if (cmd === 0x80 || (cmd === 0x90 && d[2] === 0)) off(d[1]);
    else if (cmd === 0xb0 && d[1] === 64) player()?.sustain(d[2] >= 64);
    else if (cmd === 0xb0 && (d[1] === 123 || d[1] === 120)) { audio()?.allOff(); setDown(new Set()); }
  });

  // Mouse playing: press a key, slide across others, release anywhere
  useEffect(() => {
    const up = () => { if (ptr.current !== null) { offRef.current(ptr.current); ptr.current = null; } };
    addEventListener('pointerup', up);
    return () => removeEventListener('pointerup', up);
  }, [offRef]);
  const keyDown = (n: number) => (e: React.PointerEvent) => {
    if (e.button !== 0) return;
    e.preventDefault();
    (e.target as HTMLElement).releasePointerCapture?.(e.pointerId);
    ptr.current = n;
    soundOn(a.engine);
    on(n);
  };
  const keyEnter = (n: number) => (e: React.PointerEvent) => {
    if (ptr.current === null || !e.buttons) return;
    off(ptr.current);
    ptr.current = n;
    on(n);
  };
  const key = (s: number) => ({ onPointerDown: keyDown(base + s), onPointerEnter: keyEnter(base + s) });

  return <>
    <Knobs cols={6}>
      <K p="oct" size="sm" />
      <K p="glide" size="sm" />
      <K p="vib" size="sm" />
      <T p="poly" labels={['Mono', 'Poly']} />
      <T p="v8" labels={['4 voices', '8 voices']} />
      <LabeledLed label="Gate" get={() => (audio()?.gateOpen() ? 1 : 0)} />
    </Knobs>
    <div className="kb" role="group" aria-label="Keyboard" data-tip={spec.doc.usage[1]} data-tip-title="Keyboard">
      {WHITES.map(s => (
        <div key={s} className={'wk' + (down.has(base + s) ? ' dn' : '')} {...key(s)}>
          <i>{keyLabel(s)}</i>{s % 12 === 0 && <b>{noteName(base + s - MIDI_C4)}</b>}
        </div>
      ))}
      {BLACKS.map(([s, i]) => (
        <div key={s} className={'bk' + (down.has(base + s) ? ' dn' : '')} style={{ left: `calc(${((i + 1) / WHITES.length) * 100}% - 3.4%)` }} {...key(s)}>
          <i>{keyLabel(s)}</i>
        </div>
      ))}
    </div>
    <p className="hint">Keys A–' play, W E T Y U O P are sharps, Z / X shift octave. {midi}</p>
    <Grow />
    <Outs cols={14}>
      <J p="pv" out /><J p="pg" out /><J p="pvel" out />
      <J p="voct" out /><J p="gate" out /><J p="vel" out />
      <J p="v2" out /><J p="g2" out /><J p="v3" out /><J p="g3" out /><J p="v4" out /><J p="g4" out />
      <J p="bend" out /><J p="mod" out />
    </Outs>
  </>;
}

const keys: ModuleSpec = {
  def: {
    type: 'keys', name: 'KEYS', full: 'MIDI keyboard', hp: 27, color: moduleColor('keys'),
    params: [
      param('oct', 'Octave', -3, 3, 0, { step: 1, fmt: v => (v > 0 ? '+' : '') + v }),
      param('glide', 'Glide', 0, 0.5, 0, { fmt: v => (v < 0.002 ? 'off' : sec(v)) }),
      toggle('poly', 'Poly', 0, { noauto: true }),
      voicesParam,
      vibratoParam(50),
    ],
    polyWidth: voiceCount,
    inputs: [],
    outputs: [port('voct', 'V/Oct', 'cv'), port('gate', 'Gate', 'gate'), port('vel', 'Vel', 'cv'),
      port('v2', 'V2', 'cv'), port('v3', 'V3', 'cv'), port('v4', 'V4', 'cv'),
      port('g2', 'G2', 'gate'), port('g3', 'G3', 'gate'), port('g4', 'G4', 'gate'),
      polyPort('pv', 'P V/O', 'cv', POLY_VOICES), polyPort('pg', 'P Gate', 'gate', POLY_VOICES), polyPort('pvel', 'P Vel', 'cv', POLY_VOICES),
      port('bend', 'Bend', 'cv'), port('mod', 'Mod', 'cv')],
  },
  doc: {
    purpose: 'Play notes from your computer keyboard, the screen or MIDI: pitch and gate voltages.',
    about: 'A keyboard controller. It turns key presses from your computer keyboard, the on-screen keys or a MIDI keyboard into the control voltages a voice needs: a pitch voltage, a gate that is high while a key is held, and a velocity voltage. In Poly mode it plays chords: each held key gets one of four voices, each with its own V/Oct and Gate output, and you patch one VCO, ADSR and VCA chain per voice.',
    params: {
      oct: 'Shifts the whole keyboard up or down in octaves. Z and X on the computer keyboard do the same.',
      glide: 'Portamento. Above zero, the pitch slides from one note to the next instead of jumping; the higher the setting, the slower the slide.',
      poly: 'Mono: one note at a time on V/Oct and Gate. Poly: up to four notes at once, on voice 1 (V/Oct, Gate) and voices 2–4 (V2–V4, G2–G4). A new note takes the voice that has been free the longest, or the oldest note when all four are playing.',
      vib: 'How deep a vibrato the modulation wheel, or the track’s Modulation lane, adds to the pitch when it is all the way up. At zero they only move the Mod jack.',
      v8: 'How many notes at once the P jacks carry: four, or eight for long releases and the sustain pedal, so that notes are not cut off. Every module along the thick cables then runs eight voices, which takes twice the processor time. The jacks of single voices stay four.',
    },
    inputs: {},
    outputs: {
      voct: 'Pitch, 1 volt per octave, with 0 V at C4. Patch it into VCO V/Oct so the oscillator follows the keys.',
      gate: '10 V while any key is held, 0 V when all keys are released. Every new key retriggers the gate. Patch it into ADSR Gate.',
      vel: 'How hard the key was struck, 0–10 V. Computer keys always send 8 V; a MIDI keyboard sends real velocity. In Poly mode it is the velocity of the newest note.',
      v2: 'Pitch of voice 2 in Poly mode, 1 V per octave.',
      v3: 'Pitch of voice 3 in Poly mode.',
      v4: 'Pitch of voice 4 in Poly mode.',
      g2: 'Gate of voice 2 in Poly mode.',
      g3: 'Gate of voice 3 in Poly mode.',
      g4: 'Gate of voice 4 in Poly mode.',
      pv: 'Polyphonic pitch: all voices on one thick cable, one channel each. Patch it into a VCO and that VCO plays four notes at once, or eight with Voices at 8; the VCF, ADSR and VCA after it get as many voices too. While a P jack is patched the keyboard plays chords even in Mono mode.',
      pg: 'Polyphonic gate: the gates of all voices on one cable. Patch it into an ADSR Gate to give each voice its own envelope.',
      bend: 'The pitch wheel of a MIDI keyboard, or the track’s Pitch bend lane, −5 to +5 V, for bending something other than pitch. The pitch jacks are bent already: the wheel reaches 2 semitones up and down.',
      mod: 'The modulation wheel of a MIDI keyboard, or the track’s Modulation lane, 0–10 V. Patch it into VCF Cut to brighten the sound with the wheel.',
      pvel: 'Polyphonic velocity: how hard each voice’s key was struck, 0–10 V, on its own channel. Patch it into the CV of a second VCA to make harder notes louder.',
    },
    usage: [
      'Patch V/Oct into a VCO V/Oct input and Gate into an ADSR Gate input.',
      'Play with A S D F G H J K L ; \' (white keys) and W E T Y U O P (black keys), or click and drag across the on-screen keys.',
      'Hold one key and press another: the pitch moves to the new note. Release it and the pitch returns to the note still held.',
    ],
    tips: [
      'Every jack takes several cables: Ctrl or ⌘ drag from V/Oct to send it to a second VCO as well.',
      'Drums use only the Gate output, so every key triggers the same sound.',
      'For chords, patch P V/O into a VCO and P Gate into an ADSR: the thick cables carry four or eight voices, and every module along them plays them all. The Poly cable pad preset shows it. A MIDI sustain pedal holds notes in both modes.',
    ],
  },
  audio: KeysAudio,
  Panel: KeysPanel,
};

export default keys;
