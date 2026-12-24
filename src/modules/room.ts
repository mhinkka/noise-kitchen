// ROOM: a real room around the sound, from a small studio to a church: the echoes of its walls, and the tail after them.
import type { AudioHost } from '../audio/AudioModule';
import { DspModule } from '../audio/DspModule';
import { RoomDsp } from '../audio/roomDsp';
import { hz, param, pct, port, sec } from '../core/params';
import type { ModuleSpec } from '../core/types';
import { moduleColor } from '../core/moduleGroups';

/** Knobs that are settings of the reverb itself; Dry and Wet are mixed outside it. */
const SETTINGS = ['size', 'decay', 'dist', 'damp', 'predelay', 'lowcut'];

/** Room reverb audio. The processor gets L, R and the Decay control voltage; the dry signal goes round it, so it is never delayed. */
class RoomAudio extends DspModule {
  private readonly dry: GainNode[];
  private readonly wet: GainNode[];
  /** What fills each side from the other input, while its own is empty. */
  private readonly normals: Record<'l' | 'r', GainNode>;

  /** Builds the inputs, the dry and wet paths and the outputs. */
  constructor(host: AudioHost, id: string, params: Record<string, number>) {
    super(host, id, params, RoomDsp, 'room-reverb', 3, SETTINGS);
    const l = this.input('l'), r = this.input('r'), side = [this.gain(1), this.gain(1)];
    this.normals = { l: this.gain(1), r: this.gain(1) };
    l.connect(side[0]); r.connect(side[1]);
    r.connect(this.normals.l).connect(side[0]);
    l.connect(this.normals.r).connect(side[1]);
    side.forEach((s, i) => s.connect(this.dspIn, 0, i));
    this.input('decay').connect(this.dspIn, 0, 2);
    this.dry = [this.gain(), this.gain()];
    this.wet = [this.gain(), this.gain()];
    ['l', 'r'].forEach((name, i) => {
      const out = this.output(name, this.gain(1));
      side[i].connect(this.dry[i]).connect(out);
      this.dspOut.connect(this.wet[i], i).connect(out);
    });
  }

  protected onParam(k: string, v: number) {
    if (k === 'dry') this.dry.forEach(g => this.smooth(g.gain, v));
    else if (k === 'wet') this.wet.forEach(g => this.smooth(g.gain, v));
    else super.onParam(k, v);
  }

  protected onPatched(name: string, on: boolean) { if (name === 'l' || name === 'r') this.smooth(this.normals[name].gain, on ? 0 : 1); }
}

const room: ModuleSpec = {
  def: {
    type: 'room', name: 'ROOM', full: 'Room reverb', hp: 14, color: moduleColor('room'),
    params: [
      param('size', 'Size', 3, 40, 9, { exp: true, fmt: v => (v < 10 ? v.toFixed(1) : String(Math.round(v))) + ' m' }),
      param('decay', 'Decay', 0.15, 8, 0.9, { exp: true, fmt: sec }),
      param('dist', 'Distance', 0, 1, 0.4, { fmt: pct }),
      param('damp', 'Damping', 0, 1, 0.45, { fmt: pct }),
      param('predelay', 'Pre-dly', 0, 0.2, 0, { fmt: sec }),
      param('lowcut', 'Low cut', 20, 1000, 80, { exp: true, fmt: hz }),
      param('dry', 'Dry', 0, 1, 1, { fmt: pct }),
      param('wet', 'Wet', 0, 1, 0.5, { fmt: pct }),
    ],
    inputs: [port('l', 'L'), port('r', 'R'), port('decay', 'Decay', 'cv')],
    outputs: [port('l', 'L'), port('r', 'R')],
  },
  doc: {
    purpose: 'Puts the sound in a real room, from a small studio to a church.',
    about: 'A room reverb. It works out how sound bounces off the walls, floor and ceiling of a room as large as you say, which gives the first, separate echoes that tell the ear how big a place is. After them comes the tail, where the echoes have become too many to tell apart. Compared with PLATE, which is a smooth, dense shimmer from the first moment, ROOM sounds like a place: natural for drums, guitars and voices.',
    params: {
      size: 'The longest side of the room, in metres; its width and height follow. A small room answers at once and colours the sound, a large one answers late.',
      decay: 'How long the tail lasts: the time it takes to fall by 60 dB, which is from loud to hardly heard. A living room has about 0.5 s, a concert hall 2 s, a church 4 s or more.',
      dist: 'How far away the sound is. Near, the first echoes come late and quiet; far, they come right after the sound and most of what you hear is the room.',
      damp: 'How much the walls swallow of the highs. Low is tiles and concrete, high is curtains, carpets and sofas.',
      predelay: 'Extra time before the first echo, up to 200 ms. A little keeps words and drum hits clear of the room.',
      lowcut: 'Keeps the lows out of the room, so that bass and bass drums do not make it boom.',
      dry: 'Level of the unprocessed input in the outputs. Turn it down to 0 on an effect track.',
      wet: 'Level of the room in the outputs.',
    },
    inputs: {
      l: 'Left input. If R is empty, this signal feeds both sides.',
      r: 'Right input. If L is empty, this signal feeds both sides.',
      decay: 'Control voltage for Decay: each 2 V double the time.',
    },
    outputs: { l: 'Left output: dry plus room.', r: 'Right output: dry plus room.' },
    usage: [
      'Patch the sound into L, or a stereo sound into L and R, and L and R out into AUDIO.',
      'Choose the place with Size and Decay together: 4 m and 0.3 s is a small studio, 20 m and 2 s a hall.',
      'To put all tracks in the same room, add the instrument “Shared room” and send the tracks to it.',
    ],
    tips: [
      'For a big drum sound, use 8 m and 0.6 s with Distance far up, and COMP after it.',
      'Short rooms make synths sound recorded rather than computed: try 5 m, 0.4 s and Wet at 30%.',
      'A small room before a long PLATE gives a smooth tail with the feeling of a place.',
    ],
  },
  audio: RoomAudio,
};

export default room;
