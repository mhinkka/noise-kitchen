// Pitch bend and modulation at the source of the pitch, from a keyboard's wheels and from a track's lanes.
import { beforeEach, describe, expect, it } from 'vitest';
import { Expression } from '../../src/audio/expression';

type Param = { name: string; to: number };
/** The last value every parameter was sent to, by its name. */
let last: Map<string, number>, joined: [string, string][];

/** A node whose parameters note where they are sent. */
class Node {
  readonly offset: Param & AudioParam;
  readonly gain: Param & AudioParam;
  static count = 0;
  readonly name: string;
  constructor(kind: string) {
    this.name = kind + ++Node.count;
    const param = (n: string) => ({ name: `${this.name}.${n}`, setTargetAtTime: (v: number) => void last.set(`${this.name}.${n}`, Math.round(v * 1e4) / 1e4) }) as unknown as Param & AudioParam;
    this.offset = param('offset');
    this.gain = param('gain');
  }
  connect(to: { name: string }) { joined.push([this.name, to.name]); }
}
const kind = (name: string) => class extends Node { constructor() { super(name); } };

/** An expression over one pitch, called "pitch". */
function made() {
  last = new Map(); joined = []; Node.count = 0;
  const e = new Expression({ ctx: { currentTime: 0 } as BaseAudioContext, own: n => n, pitches: () => [{ name: 'pitch' } as unknown as AudioParam] });
  e.setVibrato(60);
  return e;
}

beforeEach(() => Object.assign(globalThis, { ConstantSourceNode: kind('const'), GainNode: kind('gain'), OscillatorNode: kind('osc') }));

describe('Expression', () => {
  it('leaves the pitch alone until something bends it', () => {
    const e = made();
    e.turnWheel(0, 0);
    e.modulate(0, 0, 'track');
    expect(joined).toEqual([]);
    e.bendBy(12, 0);
    expect(joined).toEqual([['const3', 'pitch']]);
    expect(last.get('const3.offset')).toBe(1); // an octave is a volt
  });

  it('adds the wheel, over its range, to the bend of the track', () => {
    const e = made();
    e.setRange(12);
    e.turnWheel(0.5, 0);
    e.bendBy(-1, 0);
    expect(last.get('const3.offset')).toBeCloseTo(5 / 12, 3);
    // The jack follows the wheel itself, and a bend of two semitones is its full scale
    expect(last.get('const1.offset')).toBe(0);
    e.bendBy(-24, 0);
    expect(last.get('const1.offset')).toBe(-5);
  });

  it('vibrates as deep as asked, by whichever of wheel and track wants more', () => {
    const e = made();
    e.modulate(0.5, 0, 'live');
    e.modulate(0.25, 0, 'track');
    expect(joined).toEqual([['gain3', 'pitch'], ['osc4', 'gain3']]);
    expect([last.get('gain3.gain'), last.get('const2.offset')]).toEqual([0.025, 5]);
    e.modulate(0, 0, 'live');
    e.setVibrato(120);
    expect([last.get('gain3.gain'), last.get('const2.offset')]).toEqual([0.025, 2.5]);
  });

  it('only moves the jack with Vibrato at zero', () => {
    const e = made();
    e.setVibrato(0);
    e.modulate(1, 0, 'live');
    expect([joined, last.get('const2.offset')]).toEqual([[], 10]);
  });
});
