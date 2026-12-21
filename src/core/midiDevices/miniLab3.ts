// Arturia MiniLab 3: 25 keys, 8 pads in two banks, 8 knobs, 4 faders and a main knob that can be clicked.
// Everything the app knows about this controller is here. The numbers are its factory settings as others have recorded
// them, not Arturia's own: for its Arturia mode https://openaudiovisual.com/controllers/arturia-minilab3/, for its DAW mode
// the scripts for Live (https://github.com/gluon/AbletonLive12_MIDIRemoteScripts) and Logic
// (https://github.com/elewarr/MiniLab3.device). Arturia's MIDI Control Center can change them.
import { CC, MIDI, midiKind, type MidiData } from '../midiMessage';
import type { ControlAction, TransportButton } from './controlAction';
import { isControl, MidiDevice, type DevicePart } from './midiDevice';

/** The controller numbers of its knobs and faders from left to right, in its Arturia mode and in its DAW mode. */
const KNOBS = [[74, 71, 76, 77, 93, 18, 19, 16], [86, 87, 89, 90, 110, 111, 116, 117]];
const FADERS = [[82, 83, 85, 17], [14, 15, 30, 31]];
/** Turning the main knob, by itself and with Shift, in both modes. It sends 64 plus or minus the steps. */
const TURN = [114, 28], SHIFT_TURN = [112, 29], CENTRE = 64;
/** Clicking it, by itself and with Shift. Those of the DAW mode are known; 115 and 113 are what Arturia's other controllers send. */
const CLICK = [118, 119, 115, 113];
const SHIFT = 27;
/** The pads as transport buttons, in DAW mode. */
const TRANSPORT: Record<number, TransportButton> = { 105: 'loop', 106: 'stop', 107: 'play', 108: 'record', 109: 'tap' };
/** What those are called on the pads. */
const LABELS: Record<TransportButton, string> = { loop: 'Loop', stop: 'Stop', play: 'Play', record: 'Record', tap: 'Tap' };
/** The note of the first pad, and how many pads a bank has. */
const FIRST_PAD = 36, BANK = 8;

/** The place of a controller number in either mode, or −1. */
const placeOf = (modes: number[][], cc: number) => Math.max(...modes.map(m => m.indexOf(cc)));

export class MiniLab3 extends MidiDevice {
  /** Whether a port belongs to a MiniLab 3. */
  static matches(port: string) { return /mini\s*lab\s*3/i.test(port); }

  protected readonly padChannel = 10;
  readonly known = true;
  readonly knobs = 8;
  readonly faders = 4;
  readonly parts: readonly DevicePart[] = [
    { name: 'Keys', does: 'Play the instrument you see.', has: d => !this.isPad(d) && (midiKind(d) === MIDI.noteOn || midiKind(d) === MIDI.noteOff) },
    { name: 'Pads', does: 'Play the drum kit in the song, whatever the keys play. Bank B has more drums.', has: d => this.isPad(d) },
    { name: 'Eight knobs', does: 'Move the knobs named in the bar over the rack. To choose others, right-click a knob on screen.', has: d => this.action(d)?.kind === 'knob' },
    { name: 'Four faders', does: 'Set the volume of the first four tracks. In Settings they can be given to the track you see.', has: d => this.action(d)?.kind === 'fader' },
    { name: 'Main knob', does: 'Turn it to go through the tracks. Click it for a list of instruments, turn to choose, and click to load.', has: d => isControl(d, ...TURN, ...SHIFT_TURN, ...CLICK) },
    { name: 'Touch strips', does: 'One bends the notes. The other adds vibrato, or what else the instrument does with modulation.', has: d => midiKind(d) === MIDI.bend || isControl(d, CC.modulation) },
    { name: 'Transport pads', does: 'In its DAW mode, some pads play, stop, record, loop and tap the tempo.', has: d => this.action(d)?.kind === 'transport' },
    { name: 'Sustain pedal', does: 'If you plug one in, it holds the notes after you let go of the keys.', has: d => isControl(d, CC.sustain) },
  ];
  readonly tips = [
    'Hold Shift and press pad 3 to change to its DAW mode, whose pads can run the song.',
    'The song’s tempo is sent to its arpeggiator. If that does not keep time, set the MiniLab’s own Sync to USB or Auto.',
    'If a knob or fader does nothing at first, keep turning: it takes over when it meets the knob on screen.',
  ];

  get name() { return 'MiniLab 3'; }

  /** Only its MIDI port is played from. The others are its DIN socket, the Mackie remote control of other programs, and Arturia's own software. */
  get listens() { return !/\b(din|thru|mcu|hui|alv)\b/i.test(this.port); }
  get followsClock() { return this.listens; }

  controlName(d: MidiData) {
    if (this.isPad(d)) {
      const i = d[1] - FIRST_PAD;
      return midiKind(d) === MIDI.pressure || i < 0 || i >= BANK * 2 ? 'Pad' : `Pad ${i % BANK + 1}${i < BANK ? '' : ', bank B'}`;
    }
    if (midiKind(d) === MIDI.bend) return 'Pitch strip';
    if (midiKind(d) !== MIDI.control) return undefined;
    const cc = d[1], knob = placeOf(KNOBS, cc), fader = placeOf(FADERS, cc);
    if (knob >= 0) return `Knob ${knob + 1}`;
    if (fader >= 0) return `Fader ${fader + 1}`;
    if (cc === 1) return 'Modulation strip';
    if (cc === SHIFT) return 'Shift';
    if (TURN.includes(cc)) return 'Main knob';
    if (SHIFT_TURN.includes(cc)) return 'Shift + main knob';
    if (CLICK.includes(cc)) return 'Main knob click';
    return TRANSPORT[cc] && `${LABELS[TRANSPORT[cc]]} pad`;
  }

  action(d: MidiData): ControlAction | undefined {
    if (midiKind(d) !== MIDI.control) return undefined;
    const cc = d[1], value = d[2], knob = placeOf(KNOBS, cc), fader = placeOf(FADERS, cc);
    if (knob >= 0) return { kind: 'knob', index: knob, value: value / 127 };
    if (fader >= 0) return { kind: 'fader', index: fader, value: value / 127 };
    if (TURN.includes(cc) || SHIFT_TURN.includes(cc)) return { kind: 'browse', steps: value - CENTRE, shift: SHIFT_TURN.includes(cc) };
    if (cc === SHIFT) return { kind: 'none' };
    // Buttons send a value when they are pressed and 0 when they are let go
    if (CLICK.includes(cc)) return { kind: value ? 'choose' : 'none' };
    if (TRANSPORT[cc]) return value ? { kind: 'transport', button: TRANSPORT[cc] } : { kind: 'none' };
    return undefined;
  }
}
