// Echoes in time with the song, and the instruments that need them.
import { describe, expect, it } from 'vitest';
import { enginePatch } from '../../src/core/bypass';
import { fittedEcho } from '../../src/core/echoTime';
import { isSequencer, runsOnNotes } from '../../src/core/songPlayback';
import { PRESETS } from '../../src/presets';

describe('fittedEcho', () => {
  it('goes to the nearest sixteenth of the tempo', () => {
    expect(fittedEcho(0.35, 124)).toBeCloseTo(3 * 60 / 124 / 4);
    expect(fittedEcho(0.35, 90)).toBeCloseTo(2 * 60 / 90 / 4);
  });
  it('leaves what is far shorter alone, and what would be too long', () => {
    expect(fittedEcho(0.02, 120)).toBe(0.02);
    expect(fittedEcho(2, 4)).toBe(2);
  });
});

it('every instrument that notes run follows their pitch, where a sequencer sets that of an oscillator', () => {
  const off = PRESETS.filter(p => {
    const { modules, cables } = enginePatch(p.patch), movable = modules.filter(m => 'trans' in m.params);
    return runsOnNotes(p.patch) && movable.some(m => cables.some(c => c.from.m === m.id && c.to.p === 'voct')) && !movable.some(m => m.params.track >= 0.5);
  });
  expect(off.map(p => p.name)).toEqual([]);
});

it('no instrument adds up the pitches of two sequencers that both follow the note, or of one and the keys, which would move it twice', () => {
  const off = PRESETS.filter(p => {
    const { modules, cables } = enginePatch(p.patch), moved = new Set(modules.filter(m => m.params.track >= 0.5 || cables.some(c => c.from.m === m.id && ['voct', 'pv'].includes(c.from.p)) && ['keys', 'midicv', 'trackin'].includes(m.type)).map(m => m.id));
    return modules.some(m => m.type === 'mix' && new Set(cables.filter(c => c.to.m === m.id && moved.has(c.from.m)).map(c => c.from.m)).size > 1);
  });
  expect(off.map(p => p.name)).toEqual([]);
});

it('every instrument with a sequencer has its DELAY keep to the song, or its echoes would fall between the steps', () => {
  const off = PRESETS.filter(p => { const { modules } = enginePatch(p.patch); return modules.some(isSequencer) && modules.some(m => m.type === 'delay' && !(m.params.fit >= 0.5)); });
  expect(off.map(p => p.name)).toEqual([]);
});
