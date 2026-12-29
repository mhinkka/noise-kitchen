// SPLIT, MERGE and GATE hand gates on exactly, each to the voice it belongs to; and what SPLIT and XFADE rest on.
import { beforeAll, describe, expect, it } from 'vitest';
import type { AudioHost } from '../../src/audio/AudioModule';
import { fadeTable } from '../../src/audio/crossfade';
import { getSpec } from '../../src/modules';
import { polyLayout } from '../../src/core/poly';
import { build } from '../../src/presetKit';
import type { ModType } from '../../src/core/types';
import { PolyModule } from '../../src/audio/PolyModule';
import { FakeContext, installFakeAudio } from './fakeAudio';

beforeAll(() => installFakeAudio());

/** A module by itself, and what it tells of gates: "port:voice +time". */
function alone(type: ModType, set: Record<string, number> = {}) {
  const told: string[] = [], ctx = new FakeContext(), { audio: Audio, def } = getSpec(type);
  const host = {
    ctx, silentSink: ctx.destination, resume() { /* nothing */ },
    emitGate: (_m: string, p: string, on: boolean, t: number, v?: number) => told.push(`${p}${v === undefined ? '' : `:${v}`} ${on ? '+' : '-'}${t}`),
    emitSkipped: (_m: string, p: string, _t: number, v?: number) => told.push(`${p}${v === undefined ? '' : `:${v}`} ~`),
    sourceVolts: (_m: string, p: string, v: number) => (p === 'in' ? v : Number(p.slice(1)) * 10),
  };
  const m = new Audio(host as unknown as AudioHost, 'm', { ...Object.fromEntries(def.params.map(p => [p.id, p.def])), ...set });
  m.init();
  /** What was told since the last time. */
  return { m, ctx, host: host as unknown as AudioHost, heard: () => told.splice(0) };
}

describe('SPLIT', () => {
  it('sends the gate of each voice to its jack at the same time, and one of a mono cable to all', () => {
    const { m, heard } = alone('split');
    expect(m.isGateInput('gate')).toBe(true);
    m.receiveGate('gate', true, 1, 'c:2', 2);
    m.receiveGate('gate', false, 2, 'c:2', 2);
    expect(heard()).toEqual(['g3 +1', 'g3 -2']);
    m.receiveGate('gate', true, 3, 'c');
    expect(heard()).toHaveLength(8);
    m.receiveSkipped('gate', 4);
    expect(heard()).toContain('g8 ~');
  });

  it('knows the voltage planned for a voice', () => {
    expect(alone('split').m.plannedVolts('v3', 0, 1)).toBe(2);
    expect(alone('merge').m.plannedVolts('out', 2, 1)).toBe(30);
  });

  it('gets every channel of a cable though it runs one voice, and MERGE makes as many as it is set to', () => {
    const l = polyLayout(build([['k', 'keys'], ['s', 'split'], ['m', 'merge', { n: 3 }], ['v', 'vco'], ['o', 'audio']], 'k.pv>s.in s.v1>m.v1 m.out>v.voct v.saw>o.l'));
    expect([l.voices('s'), l.inChannels('s', 'in'), l.outChannels('s', 'v1'), l.inChannels('m', 'v1'), l.outChannels('m', 'out'), l.voices('v')]).toEqual([1, 8, 1, 1, 3, 3]);
  });
});

describe('MERGE', () => {
  it('sends the gates of its jacks as voices', () => {
    const { m, heard } = alone('merge');
    m.receiveGate('g4', true, 1);
    m.receiveGate('g4', false, 2);
    m.receiveSkipped('g1', 3);
    expect(heard()).toEqual(['gate:3 +1', 'gate:3 -2', 'gate:0 ~']);
  });
});

describe('GATE', () => {
  it('waits with a gate until it is nearly due, and tells when it ends', () => {
    const { m, ctx, heard } = alone('gate', { mode: 1, delay: 1, length: 0.5 });
    m.receiveGate('gate', true, 0);
    m.tick(0.5);
    expect(heard()).toEqual([]);
    m.tick(0.95);
    expect(heard()).toEqual(['out +1']);
    ctx.currentTime = 1.45;
    m.tick(1.45);
    expect(heard()).toEqual(['out -1.5', 'end +1.5', 'end -1.505']);
  });

  it('takes back an end it sent ahead when a new gate rises before it', () => {
    const { m, heard } = alone('gate', { mode: 1, length: 0.05 });
    m.receiveGate('gate', true, 0);
    heard();
    m.receiveGate('gate', true, 0.02);
    expect(heard().slice(0, 2)).toEqual(['out -0.02', 'out +0.02']);
  });
});

describe('the curves of XFADE', () => {
  it('let one side out as the other comes in, together equally loud or straight', () => {
    const [a, b] = [fadeTable(false, false), fadeTable(true, false)], [x, y] = [fadeTable(false, true), fadeTable(true, true)];
    expect([a[0], b[0], x[0], y[0]].map(Math.round)).toEqual([1, 0, 1, 0]);
    for (const i of [0, 100, 256, 400, 512]) {
      expect(a[i] ** 2 + b[i] ** 2).toBeCloseTo(1, 5);
      expect(x[i] + y[i]).toBeCloseTo(1, 5);
    }
  });
});

describe('voices that are not there, or left out', () => {
  it('stay out of MERGE: a gate beyond its Voices would play another voice', () => {
    const { m, heard } = alone('merge', { n: 2 });
    m.receiveGate('g2', true, 1);
    m.receiveGate('g3', true, 1);
    m.receiveGate('g3', false, 2);
    m.receiveSkipped('g3', 3);
    expect(heard()).toEqual(['gate:1 +1']);
  });

  it('are left out one by one, so that what counts the others keeps its place', () => {
    const { m, heard } = alone('merge');
    m.receiveSkipped('g2', 1);
    expect(heard()).toEqual(['gate:1 ~']);
    const split = alone('split');
    split.m.receiveSkipped('gate', 1, 1);
    expect(split.heard()).toEqual(['g2 ~']);
  });
});

describe('PolyModule', () => {
  /** GATE or another module with three voices, and what its voices were told. */
  const three = (type: ModType) => {
    const { host, heard } = alone(type), { audio, def } = getSpec(type);
    return { m: new PolyModule(host, 'm', Object.fromEntries(def.params.map(p => [p.id, p.def])), audio, def, 3), heard };
  };

  it('hands on a gate that is left out, to its voice or to all', () => {
    const { m, heard } = three('gate');
    m.init();
    heard();
    m.receiveSkipped('gate', 0, 2);
    m.receiveSkipped('gate', 0);
    expect(heard()).toEqual(['out:2 ~', 'out:0 ~', 'out:1 ~', 'out:2 ~']);
  });

  it('tells its voices when samples came, and when the value of a line is due', () => {
    const { m } = three('sampler'), told: unknown[] = [];
    for (const v of m.voices) { v.samplesChanged = ids => { told.push([...ids]); }; v.drive = (...x) => { told.push(x); }; }
    m.samplesChanged(new Set(['s']));
    m.drive('level', 0.5, 7);
    expect(told).toEqual([['s'], ['s'], ['s'], ['level', 0.5, 7], ['level', 0.5, 7], ['level', 0.5, 7]]);
  });
});
