// KIT: a whole drum kit, with a sound of its own for each note of General MIDI's drum map. It plays notes as KEYS does, and
// takes triggers as the other drum modules do. The sound is computed by KitDsp.
import { useEffect, useRef } from 'react';
import type { AudioHost } from '../audio/AudioModule';
import { DspModule } from '../audio/DspModule';
import { KitDsp } from '../audio/kitDsp';
import { LiveNotes } from '../audio/liveNotes';
import type { NoteReceiver, NoteSource } from '../audio/noteReceiver';
import { gmDrumName } from '../core/generalMidi';
import { moduleColor } from '../core/moduleGroups';
import { clamp, noteName, param, port } from '../core/params';
import type { ModuleSpec } from '../core/types';
import { keyLabel, useComputerKeys } from '../ui/computerKeys';
import { useAudio, usePanel } from '../ui/context';
import { Grow, Ins, J, K, Knobs, Outs, PortRow } from '../ui/controls';
import { useLatest, useRaf } from '../ui/hooks';
import { useLiveNotes } from '../ui/liveNotes';
import { useMidiInput } from '../ui/midi';
import { changedKnob } from '../core/undoLabels';

const SETTINGS = ['tune', 'decay', 'tone', 'level', 'drum'];
/** Constant sources that carry notes to the processor, used in turn. More notes than this at once are rare, and a millisecond apart is enough. */
const LANES = 8;
/** How long a note stays on its lane, in seconds. */
const LANE_HOLD = 0.001;
/** The processor's input channels after the lanes. */
const JACKS = ['kick', 'snare', 'closed', 'open', 'gate', 'voct', 'vel'];
/** Its output channels. A jack of its own takes its drums out of the mix. */
const OUTS = ['l', 'r', 'kicko', 'snareo', 'hatso', 'perco'];
/** The settings that say whether those jacks are patched. */
const OWN: Readonly<Record<string, string>> = { kicko: 'kickOn', snareo: 'snareOn', hatso: 'hatsOn', perco: 'percOn' };
/** The note of the computer key A: the C below the kick, so that Z / X keep to whole octaves. */
const BASE = 36, MIDI_C4 = 60;
/** How hard a pad, or a computer key, strikes. */
const PAD_VEL = 0.8;

/**
 * Drum kit audio. Notes travel to the processor as voltages rather than as messages, as those land on the very sample
 * they are meant for, also when a song is rendered to a file. Public so that the panel can play it and show its hits.
 */
export class KitAudio extends DspModule implements NoteReceiver {
  private readonly lanes: ConstantSourceNode[] = [];
  private lane = 0;
  private readonly live: LiveNotes;
  /** When each drum was last struck. */
  private readonly hits = new Map<number, number>();

  constructor(host: AudioHost, id: string, params: Record<string, number>) {
    super(host, id, params, KitDsp, 'kit', LANES + JACKS.length, SETTINGS, OUTS.length);
    this.live = new LiveNotes((n, vel, t) => host.notePlayed(id, n, vel, t));
    for (let i = 0; i < LANES; i++) {
      const lane = this.constant(0);
      lane.connect(this.dspIn, 0, i);
      this.lanes.push(lane);
    }
    JACKS.forEach((j, i) => this.input(j).connect(this.dspIn, 0, LANES + i));
    OUTS.forEach((o, i) => this.dspOut.connect(this.output(o, this.gain(1)), i));
  }

  protected onPatched(p: string, on: boolean) { if (p === 'vel') this.setDsp({ velOn: on ? 1 : 0 }); }
  protected onOutputPatched(p: string, on: boolean) { if (OWN[p]) this.setDsp({ [OWN[p]]: on ? 1 : 0 }); }
  protected onDspReady() {
    this.setDsp({ velOn: this.isPatched('vel') ? 1 : 0, ...Object.fromEntries(Object.entries(OWN).map(([p, k]) => [k, this.isOutputPatched(p) ? 1 : 0])) });
  }

  protected onDspMessage(m: { struck?: number[] }) { for (const n of m.struck ?? []) this.hits.set(n, this.ctx.currentTime); }

  noteOn(n: number, vel = PAD_VEL, t = this.ctx.currentTime, source: NoteSource = 'live') {
    if (source === 'live') {
      this.host.resume();
      this.live.on(n, vel, t);
    }
    const { offset } = this.lanes[this.lane];
    this.lane = (this.lane + 1) % LANES;
    offset.setValueAtTime(n + clamp(vel, 0, 1) / 2, t);
    offset.setValueAtTime(0, t + LANE_HOLD);
  }

  /** A drum rings out by itself; only a recording needs to know that the key is up. */
  noteOff(n: number, t = this.ctx.currentTime, source: NoteSource = 'live') { if (source === 'live') this.live.off(n, t); }
  allOff(t = this.ctx.currentTime, source: NoteSource = 'live') { if (source === 'live') this.live.allOff(t); }

  /** Lets go of everything played live, when the panel goes away. */
  release() { this.allOff(); }

  /** How bright a drum's light is now: 1 when struck, fading in about a tenth of a second. */
  flash(n: number) {
    const t = this.hits.get(n);
    return t === undefined ? 0 : Math.exp(-Math.max(0, this.ctx.currentTime - t) / 0.08);
  }
}

/** The pads, row by row: a note, and its name in the few letters a pad has room for. */
const PADS: readonly (readonly [note: number, label: string])[] = [
  [36, 'Kick 1'], [35, 'Kick 2'], [38, 'Snare 1'], [40, 'Snare 2'], [37, 'Side stick'], [39, 'Clap'], [54, 'Tambourine'],
  [42, 'Hat closed'], [44, 'Hat pedal'], [46, 'Hat open'], [49, 'Crash 1'], [57, 'Crash 2'], [55, 'Splash'], [52, 'China'],
  [41, 'Tom 1'], [43, 'Tom 2'], [45, 'Tom 3'], [47, 'Tom 4'], [48, 'Tom 5'], [50, 'Tom 6'], [51, 'Ride 1'],
  [59, 'Ride 2'], [53, 'Bell'], [56, 'Cowbell'], [60, 'Bongo high'], [61, 'Bongo low'], [62, 'Conga mute'], [63, 'Conga high'],
  [64, 'Conga low'], [65, 'Timbale hi'], [66, 'Timbale lo'], [67, 'Agogo high'], [68, 'Agogo low'], [69, 'Cabasa'], [70, 'Maracas'],
  [75, 'Claves'], [76, 'Wood high'], [77, 'Wood low'], [73, 'Guiro short'], [74, 'Guiro long'], [78, 'Cuica mute'], [79, 'Cuica open'],
  [71, 'Whistle sh'], [72, 'Whistle lg'], [80, 'Triang mute'], [81, 'Triang open'], [58, 'Vibraslap'],
];

/** The pads of every drum: a press plays one, and each lights up when it is struck, from wherever. */
function Pads({ base, on, off }: { base: number; on(n: number): void; off(n: number): void }) {
  const audio = useAudio<KitAudio>();
  const { spec } = usePanel();
  const lights = useRef(new Map<number, HTMLElement>());
  /** The note each pointer holds. */
  const held = useRef(new Map<number, number>());
  const offRef = useLatest(off);
  useRaf(() => { const a = audio(); lights.current.forEach((el, n) => { el.style.opacity = String(a?.flash(n) ?? 0); }); });
  useEffect(() => {
    const up = (e: PointerEvent) => {
      const n = held.current.get(e.pointerId);
      if (n === undefined) return;
      held.current.delete(e.pointerId);
      offRef.current(n);
    };
    addEventListener('pointerup', up);
    addEventListener('pointercancel', up);
    return () => { removeEventListener('pointerup', up); removeEventListener('pointercancel', up); };
  }, [offRef]);
  return (
    <div className="kitpads" role="group" aria-label="Drums">
      {PADS.map(([n, label]) => {
        const key = keyLabel(n - base);
        return (
          <button key={n} aria-label={gmDrumName(n)} data-tip-title={gmDrumName(n)}
            data-tip={`MIDI note ${n}, ${noteName(n - MIDI_C4)}.${key ? ` Key ${key} plays it.` : ''} ${spec.doc.extra?.pads.text}`}
            onPointerDown={e => { if (e.button) return; held.current.set(e.pointerId, n); on(n); }}
            onKeyDown={e => { if ((e.key === 'Enter' || e.key === ' ') && !e.repeat) { e.preventDefault(); on(n); off(n); } }}>
            <i ref={el => { if (el) lights.current.set(n, el); else lights.current.delete(n); }} />{label}
          </button>
        );
      })}
    </div>
  );
}

function KitPanel() {
  const { mod, a } = usePanel();
  const audio = useAudio<KitAudio>();
  const player = useLiveNotes(audio, ['keys', 'midi']);
  const base = BASE + mod.params.oct * 12;
  const on = (n: number, vel = PAD_VEL) => player()?.noteOn(n, vel), off = (n: number) => audio()?.noteOff(n);
  useComputerKeys(base, on, off, d => { a.begin(changedKnob(mod, 'oct')); a.setParam(mod.id, 'oct', clamp(mod.params.oct + d, 0, 3)); });
  const midi = useMidiInput(d => {
    const cmd = d[0] & 0xf0;
    if (cmd === 0x90 && d[2] > 0) on(d[1], d[2] / 127);
    else if (cmd === 0x80 || cmd === 0x90) off(d[1]);
    else if (cmd === 0xb0 && (d[1] === 123 || d[1] === 120)) audio()?.allOff();
  });
  return <>
    <Knobs cols={6}>
      <K p="tune" size="sm" /><K p="decay" size="sm" /><K p="tone" size="sm" /><K p="level" size="sm" /><K p="drum" size="sm" /><K p="oct" size="sm" />
    </Knobs>
    <Pads base={base} on={on} off={off} />
    <p className="hint">Keys A–' play from {noteName(base - MIDI_C4)}, Z / X shift octave. {midi}</p>
    <Grow />
    <PortRow>
      <Ins cols={7}>{JACKS.map(j => <J key={j} p={j} />)}</Ins>
      <Outs cols={6}>{OUTS.map(o => <J key={o} p={o} out />)}</Outs>
    </PortRow>
  </>;
}

const kit: ModuleSpec = {
  def: {
    type: 'kit', name: 'KIT', full: 'Drum kit', hp: 36, color: moduleColor('kit'),
    params: [
      param('tune', 'Tune', -12, 12, 0, { step: 1, fmt: v => `${v > 0 ? '+' : ''}${Math.round(v)} st` }),
      param('decay', 'Decay', 0.25, 4, 1, { exp: true, fmt: v => `×${v.toFixed(2)}` }),
      param('tone', 'Tone', -1, 1, 0, { fmt: v => `${v > 0 ? '+' : ''}${Math.round(v * 100)}%` }),
      param('level', 'Level', 0, 2, 1),
      param('drum', 'Drum', 35, 81, 60, { step: 1, norand: true, fmt: v => String(Math.round(v)) }),
      param('oct', 'Octave', 0, 3, 0, { step: 1, norand: true, fmt: v => '+' + v }),
    ],
    inputs: [
      port('kick', 'Kick', 'gate'), port('snare', 'Snare', 'gate'), port('closed', 'Closed', 'gate'), port('open', 'Open', 'gate'),
      port('gate', 'Gate', 'gate'), port('voct', 'V/Oct', 'cv'), port('vel', 'Vel', 'cv'),
    ],
    outputs: [port('l', 'L'), port('r', 'R'), port('kicko', 'Kick'), port('snareo', 'Snare'), port('hatso', 'Hats'), port('perco', 'Perc')],
  },
  doc: {
    purpose: 'A whole drum kit in one module: 47 drums, played by notes or triggers.',
    about: 'Every note from B1 (35) to A5 (81) plays a drum of its own, in the order of General MIDI’s drum map, so drum tracks made for other instruments play as they should. Like KEYS, it plays the notes of the track it is on, and it can be played from the computer keyboard, the pads and a MIDI keyboard, and recorded. Closing the hi-hat cuts off the open one, and the whistles, guiros, cuicas and triangles cut each other off too. Up to 16 drums sound at once.',
    params: {
      tune: 'Tunes all the drums up or down, by up to an octave.',
      decay: 'How long the drums ring: a quarter to four times as long as usual.',
      tone: 'Darker to the left, brighter to the right.',
      level: 'The loudness of the kit, at every output.',
      drum: 'The drum that Gate plays, as a MIDI note number. With V/Oct patched, it is the drum at 0 V, and each twelfth of a volt is the next one.',
      oct: 'Shifts which drums the computer keyboard plays. Z and X turn it.',
    },
    inputs: {
      kick: 'Each rise above 1 V plays Bass drum 1. Patch a TRIGS row, EUCLID or a SEQ-3x8 step here.',
      snare: 'Plays the acoustic snare.',
      closed: 'Plays the closed hi-hat, which cuts off the open one.',
      open: 'Plays the open hi-hat.',
      gate: 'Plays the drum chosen by Drum and V/Oct.',
      voct: 'Chooses the drum for Gate, a semitone for each: 0 V is the one on the Drum knob. Patch a sequencer’s pitch here to play fills and melodies of drums.',
      vel: 'How hard the jacks’ hits are, 0–10 V, read at each hit. Without a cable it is 8 V.',
    },
    outputs: {
      l: 'The kit in stereo, left: every drum that has no jack of its own in use.',
      r: 'The kit in stereo, right.',
      kicko: 'The bass drums by themselves. While this is patched, they leave L and R, so you can treat them differently.',
      snareo: 'The snares, side stick and hand clap by themselves.',
      hatso: 'The hi-hats by themselves.',
      perco: 'Everything else by itself: toms, cymbals and hand percussion.',
    },
    usage: [
      'Patch L and R into AUDIO and press the pads, or the keys A to \'.',
      'Put it on a track and write its notes in the piano roll, or record yourself playing.',
      'Without a track, patch the four rows of TRIGS into Kick, Snare, Closed and Open.',
    ],
    tips: [
      'Patch Kick into a COMP’s Sidechain, or Snare into a PLATE, and mix them back in with MIX.',
      'In a rack with KEYS or MIDI-CV, the track’s notes play both. Use a track of its own for the drums, unless you want them layered.',
    ],
    extra: { pads: { label: 'Pads', text: 'Press to play it. It lights up whenever the drum is struck.' } },
  },
  audio: KitAudio,
  Panel: KitPanel,
};

export default kit;
