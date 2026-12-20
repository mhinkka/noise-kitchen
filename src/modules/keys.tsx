// KEYS: monophonic keyboard controller (computer keys, mouse and MIDI).
import { useEffect, useRef, useState } from 'react';
import type { NoteReceiver, NoteSource } from '../audio/noteReceiver';
import { VoiceAllocator } from '../audio/voices';
import { useLiveNotes } from '../ui/liveNotes';
import { useMidiInput } from '../ui/midi';
import { AudioHost, AudioModule } from '../audio/AudioModule';
import { clamp, noteName, param, polyPort, port, sec, toggle } from '../core/params';
import type { ModuleSpec } from '../core/types';
import { usePanel, useAudio } from '../ui/context';
import { Grow, J, K, Knobs, LabeledLed, Outs, T } from '../ui/controls';
import { useLatest } from '../ui/hooks';
import { moduleColor } from '../core/moduleGroups';

/** MIDI note number of C4, the note at 0 V. */
const MIDI_C4 = 60;

/** Number of voices in Poly mode. */
export const POLY_VOICES = 4;
/** Pitch and gate jacks of each voice; voice 1 uses the main V/Oct and Gate. */
export const voicePorts = (i: number) => (i ? { voct: 'v' + (i + 1), gate: 'g' + (i + 1) } : { voct: 'voct', gate: 'gate' });

/** The polyphonic jacks, which carry all four voices on one cable. */
const POLY_JACKS = ['pv', 'pg'];

/**
 * Keyboard audio: pitch, gate and velocity voltages, for one voice or four. Each voice has its own jacks,
 * and the P jacks carry all four on one polyphonic cable. Public so its panel can play notes.
 */
export class KeysAudio extends AudioModule implements NoteReceiver {
  private readonly pitches: ConstantSourceNode[] = [];
  private readonly velocity: ConstantSourceNode;
  private readonly voices: VoiceAllocator;

  /** Creates the V/Oct, Gate and Vel outputs, and the pitch and gate of voices 2–4. */
  constructor(host: AudioHost, id: string, params: Record<string, number>) {
    super(host, id, params);
    const gates: ConstantSourceNode[] = [];
    for (let i = 0; i < POLY_VOICES; i++) {
      const ports = voicePorts(i);
      this.pitches.push(this.output(ports.voct, this.constant(0)));
      gates.push(this.gateOutput(ports.gate));
      if (!i) this.velocity = this.output('vel', this.constant(0));
    }
    this.velocity ??= this.constant(0);
    this.polyOutput('pv', this.pitches);
    this.polyGateOutput('pg', gates);
    this.voices = new VoiceAllocator({
      play: (v, n, vel, t) => {
        this.setPitch(v, n, t);
        if (vel === null) return;
        this.velocity.offset.setValueAtTime(vel * 10, t);
        this.sendGate(voicePorts(v).gate, true, t);
        this.sendPolyGate('pg', v, true, t);
      },
      stop: (v, t) => { this.sendGate(voicePorts(v).gate, false, t); this.sendPolyGate('pg', v, false, t); },
    }, params.poly >= 0.5 ? POLY_VOICES : 1);
  }

  /** Voices to play: four in Poly mode or while a P jack is patched, otherwise one. */
  private wantVoices() {
    return this.params.poly >= 0.5 || POLY_JACKS.some(p => this.isOutputPatched(p)) ? POLY_VOICES : 1;
  }

  /** Runs as many voices as wanted now. */
  private fitVoices() {
    if (this.wantVoices() !== this.voices.count) this.voices.setCount(this.wantVoices(), this.ctx.currentTime);
  }

  protected onOutputPatched(port: string) {
    if (POLY_JACKS.includes(port)) this.fitVoices();
  }

  /** Starts MIDI note n with velocity 0–1, played live now unless told otherwise. Every new key retriggers a gate. */
  noteOn(n: number, vel = 0.8, t = this.ctx.currentTime, source: NoteSource = 'live') {
    if (source === 'live') this.host.resume();
    this.voices.noteOn(n, vel, t, source);
  }

  /** Releases MIDI note n. */
  noteOff(n: number, t = this.ctx.currentTime, source: NoteSource = 'live') { this.voices.noteOff(n, t, source); }

  /** The sustain pedal (MIDI controller 64). */
  sustain(down: boolean) { this.voices.setSustain(down, this.ctx.currentTime); }

  /** Releases every note of one source. */
  allOff(t = this.ctx.currentTime, source: NoteSource = 'live') { this.voices.allOff(t, source); }

  /** Lets go of everything played live, when the panel goes away. */
  release() { this.allOff(); }

  /** Whether any note is sounding. */
  gateOpen() { return this.voices.anyOn(); }

  protected onParam(k: string) {
    if (k === 'poly') this.fitVoices();
  }

  private setPitch(i: number, n: number, t: number) {
    const v = (n - MIDI_C4) / 12, p = this.pitches[i].offset, glide = this.params.glide;
    p.cancelScheduledValues(t);
    if (glide > 0.002) p.setTargetAtTime(v, t, glide / 3); else p.setValueAtTime(v, t);
  }
}

// Computer keys → semitones above the keyboard's base C
const KEYMAP: Record<string, number> = { a: 0, w: 1, s: 2, e: 3, d: 4, f: 5, t: 6, g: 7, y: 8, h: 9, u: 10, j: 11, k: 12, o: 13, l: 14, p: 15, ';': 16, "'": 17 };
const KEYLABEL = Object.fromEntries(Object.entries(KEYMAP).map(([k, v]) => [v, k.toUpperCase()]));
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

/** Plays the computer keyboard: A–' and W–P play notes, Z / X shift the octave. */
function useComputerKeys(base: number, on: (n: number) => void, off: (n: number) => void, shiftOctave: (d: number) => void) {
  const latestRef = useLatest({ base, on, off, shiftOctave });
  useEffect(() => {
    const pressed = new Map<string, number>();
    const kd = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (e.repeat || e.ctrlKey || e.metaKey || e.altKey || t?.closest?.('input,select,textarea,[contenteditable=true]')) return; // typing in a field or code editor
      const k = e.key.toLowerCase();
      if (k === 'z' || k === 'x') { latestRef.current.shiftOctave(k === 'z' ? -1 : 1); return; }
      if (!(k in KEYMAP) || pressed.has(k)) return;
      const n = latestRef.current.base + KEYMAP[k];
      pressed.set(k, n);
      latestRef.current.on(n);
    };
    const ku = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase(), n = pressed.get(k);
      if (n === undefined) return;
      pressed.delete(k);
      latestRef.current.off(n);
    };
    const blur = () => { for (const n of pressed.values()) latestRef.current.off(n); pressed.clear(); };
    addEventListener('keydown', kd);
    addEventListener('keyup', ku);
    addEventListener('blur', blur);
    return () => { removeEventListener('keydown', kd); removeEventListener('keyup', ku); removeEventListener('blur', blur); };
  }, [latestRef]);
}

function KeysPanel() {
  const { mod, spec, a } = usePanel();
  const audio = useAudio<KeysAudio>();
  const player = useLiveNotes(audio);
  const [down, setDown] = useState<Set<number>>(new Set());
  const base = MIDI_C4 + mod.params.oct * 12;
  const ptr = useRef<number | null>(null);

  const on = (n: number, vel = 0.8) => { player()?.noteOn(n, vel); setDown(s => new Set(s).add(n)); };
  const off = (n: number) => { audio()?.noteOff(n); setDown(s => { const c = new Set(s); c.delete(n); return c; }); };
  const offRef = useLatest(off);

  useComputerKeys(base, on, off, d => { a.begin(); a.setParam(mod.id, 'oct', clamp(mod.params.oct + d, -3, 3)); });
  const midi = useMidiInput(d => {
    const cmd = d[0] & 0xf0;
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
    <Knobs cols={4}>
      <K p="oct" size="sm" />
      <K p="glide" size="sm" />
      <T p="poly" labels={['Mono', 'Poly']} />
      <LabeledLed label="Gate" get={() => (audio()?.gateOpen() ? 1 : 0)} />
    </Knobs>
    <div className="kb" role="group" aria-label="Keyboard" data-tip={spec.doc.usage[1]} data-tip-title="Keyboard">
      {WHITES.map(s => (
        <div key={s} className={'wk' + (down.has(base + s) ? ' dn' : '')} {...key(s)}>
          <i>{KEYLABEL[s] ?? ''}</i>{s % 12 === 0 && <b>{noteName(base + s - MIDI_C4)}</b>}
        </div>
      ))}
      {BLACKS.map(([s, i]) => (
        <div key={s} className={'bk' + (down.has(base + s) ? ' dn' : '')} style={{ left: `calc(${((i + 1) / WHITES.length) * 100}% - 3.4%)` }} {...key(s)}>
          <i>{KEYLABEL[s] ?? ''}</i>
        </div>
      ))}
    </div>
    <p className="hint">Keys A–' play, W E T Y U O P are sharps, Z / X shift octave. {midi}</p>
    <Grow />
    <Outs cols={11}>
      <J p="pv" out /><J p="pg" out />
      <J p="voct" out /><J p="gate" out /><J p="vel" out />
      <J p="v2" out /><J p="g2" out /><J p="v3" out /><J p="g3" out /><J p="v4" out /><J p="g4" out />
    </Outs>
  </>;
}

const keys: ModuleSpec = {
  def: {
    type: 'keys', name: 'KEYS', full: 'MIDI keyboard', hp: 27, color: moduleColor('keys'),
    params: [
      param('oct', 'Octave', -3, 3, 0, { step: 1, fmt: v => (v > 0 ? '+' : '') + v }),
      param('glide', 'Glide', 0, 0.5, 0, { fmt: v => (v < 0.002 ? 'off' : sec(v)) }),
      toggle('poly', 'Poly'),
    ],
    inputs: [],
    outputs: [port('voct', 'V/Oct', 'cv'), port('gate', 'Gate', 'gate'), port('vel', 'Vel', 'cv'),
      port('v2', 'V2', 'cv'), port('v3', 'V3', 'cv'), port('v4', 'V4', 'cv'),
      port('g2', 'G2', 'gate'), port('g3', 'G3', 'gate'), port('g4', 'G4', 'gate'),
      polyPort('pv', 'P V/O', 'cv', POLY_VOICES), polyPort('pg', 'P Gate', 'gate', POLY_VOICES)],
  },
  doc: {
    purpose: 'Play notes from your computer keyboard, the screen or MIDI: pitch and gate voltages.',
    about: 'A keyboard controller. It turns key presses from your computer keyboard, the on-screen keys or a MIDI keyboard into the control voltages a voice needs: a pitch voltage, a gate that is high while a key is held, and a velocity voltage. In Poly mode it plays chords: each held key gets one of four voices, each with its own V/Oct and Gate output, and you patch one VCO, ADSR and VCA chain per voice.',
    params: {
      oct: 'Shifts the whole keyboard up or down in octaves. Z and X on the computer keyboard do the same.',
      glide: 'Portamento. Above zero, the pitch slides from one note to the next instead of jumping; the higher the setting, the slower the slide.',
      poly: 'Mono: one note at a time on V/Oct and Gate. Poly: up to four notes at once, on voice 1 (V/Oct, Gate) and voices 2–4 (V2–V4, G2–G4). A new note takes the voice that has been free the longest, or the oldest note when all four are playing.',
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
      pv: 'Polyphonic pitch: all four voices on one thick cable, one channel each. Patch it into a VCO and that VCO plays four notes at once; the VCF, ADSR and VCA after it become four voices too. While a P jack is patched the keyboard plays chords even in Mono mode.',
      pg: 'Polyphonic gate: the gates of all four voices on one cable. Patch it into an ADSR Gate to give each voice its own envelope.',
    },
    usage: [
      'Patch V/Oct into a VCO V/Oct input and Gate into an ADSR Gate input.',
      'Play with A S D F G H J K L ; \' (white keys) and W E T Y U O P (black keys), or click and drag across the on-screen keys.',
      'Hold one key and press another: the pitch moves to the new note. Release it and the pitch returns to the note still held.',
    ],
    tips: [
      'Every jack takes several cables: Ctrl or ⌘ drag from V/Oct to send it to a second VCO as well.',
      'Drums use only the Gate output, so every key triggers the same sound.',
      'For chords, patch P V/O into a VCO and P Gate into an ADSR: the thick cables carry four voices, and every module along them plays all four. The Poly cable pad preset shows it. A MIDI sustain pedal holds notes in both modes.',
    ],
  },
  audio: KeysAudio,
  Panel: KeysPanel,
};

export default keys;
