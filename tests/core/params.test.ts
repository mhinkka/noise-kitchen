// Knob values: converting to and from knob travel, display formats, and reading typed values.
import { describe, expect, it } from 'vitest';
import { bip, fromNorm, hz, isToggle, noteName, param, parseValue, pct, sec, toggle, toNorm } from '../../src/core/params';

const lin = param('x', 'X', -1, 1, 0, { fmt: v => v.toFixed(2) });
const amount = param('a', 'Amount', 0, 1, 0.5); // shown as a percentage, the default
const cutoff = param('cutoff', 'Cutoff', 20, 18000, 1200, { exp: true, fmt: hz });
const time = param('t', 'Time', 0.001, 5, 0.3, { exp: true, fmt: sec });
const steps = param('n', 'Steps', 1, 16, 8, { step: 1 });
const wave = param('w', 'Wave', 0, 3, 0, { step: 1, fmt: v => ['Sine', 'Tri', 'Saw', 'Square'][v] });

describe('toNorm and fromNorm', () => {
  it('map linear knobs straight and exponential knobs by ratio', () => {
    expect(toNorm(lin, 0)).toBe(0.5);
    expect(fromNorm(lin, 0.75)).toBe(0.5);
    expect(fromNorm(cutoff, 0)).toBe(20);
    expect(fromNorm(cutoff, 1)).toBe(18000);
    expect(fromNorm(cutoff, 0.5)).toBeCloseTo(Math.sqrt(20 * 18000), 0);
  });

  it('are inverses', () => {
    for (const p of [lin, cutoff, time]) for (const n of [0, 0.1, 0.37, 0.5, 0.99, 1]) expect(toNorm(p, fromNorm(p, n))).toBeCloseTo(n, 5);
  });

  it('clamp travel and snap stepped knobs', () => {
    expect(fromNorm(lin, 2)).toBe(1);
    expect(fromNorm(lin, -1)).toBe(-1);
    expect(fromNorm(steps, 0.5)).toBe(9); // 8.5 rounds up
    expect(Number.isInteger(fromNorm(steps, 0.123))).toBe(true);
  });
});

describe('display formats', () => {
  it('show hertz, seconds, percentages and note names', () => {
    expect(hz(440)).toBe('440 Hz');
    expect(hz(1500)).toBe('1.50 kHz');
    expect(hz(2.5)).toBe('2.50 Hz');
    expect(sec(0.25)).toBe('250 ms');
    expect(sec(1.5)).toBe('1.50 s');
    expect(pct(0.42)).toBe('42%');
    expect(bip(0.3)).toBe('+30%');
    expect(bip(-0.3)).toBe('-30%');
    expect(noteName(0)).toBe('C4');
    expect(noteName(9)).toBe('A4');
  });

  it('recognise on/off switches', () => {
    expect(isToggle(toggle('on', 'On'))).toBe(true);
    expect(isToggle(steps)).toBe(false);
  });
});

/** What a knob displays after typing text into it. */
const shown = (p: typeof lin, text: string) => p.fmt!(parseValue(p, text, p.def)!);

describe('parseValue', () => {
  it('reads a plain number in the unit the knob shows now', () => {
    expect(parseValue(time, '250', 0.3)).toBeCloseTo(0.25, 3); // knob shows ms
    expect(parseValue(time, '2', 1.5)).toBeCloseTo(2, 3); // knob shows s
  });

  it('converts typed units', () => {
    expect(parseValue(cutoff, '2 kHz', 1200)).toBeCloseTo(2000, -1);
    expect(parseValue(cutoff, '0.44khz', 1200)).toBeCloseTo(440, -1);
    expect(parseValue(time, '1.2 s', 0.3)).toBeCloseTo(1.2, 2);
  });

  it('takes a number out of range in the shown unit as the base unit when that fits', () => {
    expect(parseValue(cutoff, '440', 1500)).toBeCloseTo(440, -1); // 440 kHz is out of range: 440 Hz
  });

  it('lands so the knob displays exactly what was typed', () => {
    const v = parseValue(cutoff, '440 Hz', 1200)!;
    expect(hz(v)).toBe('440 Hz');
  });

  it('goes to the nearest end for numbers out of range', () => {
    // It lands within the travel that displays the end value, as typing "1.00" would
    expect(shown(lin, '5')).toBe('1.00');
    expect(shown(lin, '-5')).toBe('-1.00');
  });

  it('reads names of settings, loosely', () => {
    expect(parseValue(wave, 'saw', 0)).toBe(2);
    expect(parseValue(wave, ' SQUARE ', 0)).toBe(3);
  });

  it('reads a number on a percentage knob as a percentage', () => {
    expect(pct(parseValue(amount, '5', 0.5)!)).toBe('5%');
    expect(pct(parseValue(amount, '72%', 0.5)!)).toBe('72%');
  });

  it('accepts a comma as the decimal point', () => {
    expect(shown(lin, '0,5')).toBe('0.50');
  });

  it('returns null for text that means nothing', () => {
    expect(parseValue(lin, '', 0)).toBeNull();
    expect(parseValue(lin, 'loud', 0)).toBeNull();
  });
});
