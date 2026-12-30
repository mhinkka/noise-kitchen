// Arturia MiniLab 3: 25 keys, 8 pads in two banks, 8 knobs, 4 faders and a main knob that can be clicked.
// Everything the app knows about this controller is here. The numbers are its factory settings as others have recorded
// them, not Arturia's own, and nearly all seen on a real one (docs/midi-controller-plan.md): for its Arturia mode https://openaudiovisual.com/controllers/arturia-minilab3/, for its DAW mode
// the scripts for Live (https://github.com/gluon/AbletonLive12_MIDIRemoteScripts) and Logic
// (https://github.com/elewarr/MiniLab3.device). Arturia's MIDI Control Center can change them.
import { CC, MIDI, midiKind, type MidiData } from '../midiMessage';
import type { Light } from '../padLights';
import type { ControlAction, TransportButton } from './controlAction';
import { isControl, MidiDevice, type DevicePart } from './midiDevice';

/** The controller numbers of its knobs and faders from left to right, in its Arturia mode and in its DAW mode. */
const KNOBS = [[74, 71, 76, 77, 93, 18, 19, 16], [86, 87, 89, 90, 110, 111, 116, 117]];
const FADERS = [[82, 83, 85, 17], [14, 15, 30, 31]];
/** Turning the main knob, by itself and with Shift, in both modes. It sends 64 plus or minus the steps, and in its Arturia mode a plain 64 before each. */
const TURN = [114, 28], SHIFT_TURN = [112, 29], CENTRE = 64;
/** Clicking it, by itself and with Shift. 118 and 119 are of the DAW mode, 115 of the Arturia mode; 113 is what Arturia's other controllers send, not seen on this one yet. */
const CLICK = [118, 119, 115, 113];
/** Shift itself, in both modes. */
const SHIFT = [9, 27];
/** Pads 4 to 8 as transport buttons: in DAW mode, with Shift held. Without it they are drums there too. */
const TRANSPORT: Record<number, TransportButton> = { 105: 'loop', 106: 'stop', 107: 'play', 108: 'record', 109: 'tap' };
/** What those are called on the pads. */
const LABELS: Record<TransportButton, string> = { loop: 'Loop', stop: 'Stop', play: 'Play', record: 'Record', tap: 'Tap' };
/** The note of the first pad, and how many pads a bank has. */
const FIRST_PAD = 36, BANK = 8;

/**
 * Its ports that are not for playing: its DIN socket, the Mackie remote control of other programs, and Arturia's own software. macOS and Linux name them.
 * Windows only numbers all but the first, as "MIDIIN2 (Minilab3)".
 */
const OTHER_PORT = /\b(din|thru|mcu|hui|alv)\b|\bmidi(in|out)\d+\b/i;

/**
 * Messages to its display and pads, which Arturia does not document: from https://gist.github.com/Janiczek/04a87c2534b9d1435a1d8159c742d260 and the
 * script for Live, and tried on a real one. It takes only those of the mode it is in, Arturia (1) or DAW (2), and does not say which that is, so
 * each is sent for both.
 */
const HEAD = [0xf0, 0x00, 0x20, 0x6b, 0x7f, 0x42], END = 0xf7, MODES = [1, 2];
/** The lamps of the pads of bank A and of bank B, by the numbers that keep their colour when the bank or the mode changes, until it is unplugged. */
const LAMPS = [0x34, 0x44];
/** How many letters a line of the display holds. */
const LINE = 18;

/** A line for the display, which only knows plain letters: others lose their marks, or are left out. */
const plain = (text: string) => [...text.replace(/[×✕]/g, 'x').replace(/[−–—]/g, '-').replace(/[’‘]/g, "'").replace(/♯/g, '#').replace(/♭/g, 'b').normalize('NFD')]
  .map(c => c.charCodeAt(0)).filter(c => c >= 32 && c < 127).slice(0, LINE);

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
    { name: 'Pads', does: 'Play the drum kit in the song, whatever the keys play. Bank B has more drums. Choose what each plays in the drum editor, under Drums… While Launch shows over the tracks, bank A starts scenes instead, and bank B the clips of the track on show.', has: d => this.isPad(d) },
    { name: 'Eight knobs', does: 'Move the knobs named in the bar over the rack. To choose others, right-click a knob on screen.', has: d => this.action(d)?.kind === 'knob' },
    { name: 'Four faders', does: 'Set the volume of the first four tracks. In Settings they can be given to the track you see.', has: d => this.action(d)?.kind === 'fader' },
    { name: 'Main knob', does: 'Turn it to go through the tracks. Click it for a list of instruments, turn to choose, and click to load.', has: d => isControl(d, ...TURN, ...SHIFT_TURN, ...CLICK) },
    { name: 'Touch strips', does: 'One bends the notes. The other adds vibrato, or what else the instrument does with modulation.', has: d => midiKind(d) === MIDI.bend || isControl(d, CC.modulation) },
    { name: 'Transport pads', does: 'In its DAW mode, hold Shift: pads 4 to 8 then loop, stop, play, record and tap the tempo.', has: d => this.action(d)?.kind === 'transport' },
    { name: 'Sustain pedal', does: 'If you plug one in, it holds the notes after you let go of the keys.', has: d => isControl(d, CC.sustain) },
  ];
  readonly tips = [
    'Hold Shift and press pad 3, marked Prog, to change to its DAW mode. There, Shift with pads 4 to 8 runs the song.',
    'If a key you hold plays over and over, its arpeggiator is on: Shift with pad 1, marked Arp, switches it off.',
    'The song’s tempo is sent to its arpeggiator. If that does not keep time, set the MiniLab’s own Sync to USB or Auto.',
    'If a knob or fader does nothing at first, keep turning: it takes over when it meets the knob on screen.',
  ];

  get name() { return 'MiniLab 3'; }

  /** Only its MIDI port is played from. */
  get listens() { return !OTHER_PORT.test(this.port); }
  get followsClock() { return this.listens; }
  get waitsForStart() { return true; }
  get shows() { return this.listens; }
  readonly pads = Array.from({ length: BANK * 2 }, (_, i) => FIRST_PAD + i);
  /** By its bank, A or B, and the number printed on it. */
  readonly padName = (place: number) => `${'AB'[Math.floor(place / BANK)]}${place % BANK + 1}`;

  display(title: string, text: string) { return MODES.map(m => [...HEAD, 4, m, 0x60, 1, ...plain(title), 0, 2, ...plain(text), 0, END]); }
  /** It gives a pad its own colour back when it is struck and let go; and in the mode that Shift with pad 3 changes to, it has not taken the colours yet. */
  relights(d: MidiData) { return this.isPad(d) || (isControl(d, ...SHIFT) && !d[2]); }
  padLight(note: number, light: Light) {
    const i = note - FIRST_PAD, lamp = LAMPS[Math.floor(i / BANK)];
    return lamp === undefined ? [] : MODES.map(m => [...HEAD, 2, m, 0x16, lamp + i % BANK, ...light.map(x => Math.round(x * 127)), END]);
  }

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
    if (SHIFT.includes(cc)) return 'Shift';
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
    if (SHIFT.includes(cc)) return { kind: 'none' };
    // Buttons send a value when they are pressed and 0 when they are let go
    if (CLICK.includes(cc)) return { kind: value ? 'choose' : 'none' };
    if (TRANSPORT[cc]) return value ? { kind: 'transport', button: TRANSPORT[cc] } : { kind: 'none' };
    return undefined;
  }
}
