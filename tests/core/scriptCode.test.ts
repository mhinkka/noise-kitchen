// Scripted DSP: the wrapper the code runs in (run here directly, as the worklet would), the syntax
// check, the example scripts, and bypassing scripts when they stall the audio.
import { describe, expect, it } from 'vitest';
import { makeModule, sanitize } from '../../src/core/patch';
import { bypassScripts, MAX_VOLTS, playsScripts, scriptName, STARTER_SCRIPT, syntaxError, wrapScript } from '../../src/core/scriptCode';
import { makeSub } from '../../src/core/subpatch';
import type { Patch } from '../../src/core/types';
import { MORPH_OSC, MULTI_FILTER, SCRIPT_EXAMPLES } from '../../src/scriptExamples';

const N = 128, SR = 48000;

/** A processor running code with ins inputs and outs outputs, built as the worklet builds it; posted messages go to msgs. */
function processor(code: string, ins = 4, outs = 4) {
  const Dsp = new Function(`return (${wrapScript(code, ins, outs)});`)();
  const dsp = new Dsp(SR);
  const msgs: { error?: string }[] = [];
  dsp.post = (m: { error?: string }) => msgs.push(m);
  const outArrays = Array.from({ length: outs }, () => new Float32Array(N));
  /** Runs one block with the given inputs (missing ones silent), returning the outputs. */
  const run = (inputs: Float32Array[] = [], knobs: Record<string, number> = {}) => {
    Object.assign(dsp.p, knobs);
    dsp.process(inputs, outArrays[0], outArrays[1] ?? outArrays[0], outArrays.slice(2));
    return outArrays;
  };
  return { dsp, msgs, run };
}

const filled = (v: number) => new Float32Array(N).fill(v);
const peak = (a: Float32Array) => a.reduce((m, x) => Math.max(m, Math.abs(x)), 0);

describe('the script wrapper', () => {
  it('runs the starter script: In 1 to Out 1, scaled by knob A', () => {
    const { run, msgs } = processor(STARTER_SCRIPT);
    expect(run([filled(2)], { a: 0.5 })[0][10]).toBeCloseTo(1);
    expect(msgs).toEqual([]);
  });

  it('reads unpatched inputs as silence', () => {
    const { run } = processor('class { process(ins, outs) { outs[0].set(ins[3]); } }');
    expect(peak(run([filled(1)])[0])).toBe(0);
  });

  it(`limits outputs to ±${MAX_VOLTS} V and turns NaN into silence`, () => {
    const { run } = processor('class { process(ins, outs) { outs[0].fill(1000); outs[1].fill(-1000); outs[2].fill(NaN); } }');
    const o = run();
    expect(o[0][0]).toBe(MAX_VOLTS);
    expect(o[1][0]).toBe(-MAX_VOLTS);
    expect(o[2][0]).toBe(0);
  });

  it('reports an error in the constructor on the first block, and stays silent', () => {
    const { run, msgs } = processor('class { constructor() { throw new Error("boom"); } process(ins, outs) { outs[0].fill(1); } }');
    expect(peak(run()[0])).toBe(0);
    expect(msgs).toEqual([{ error: 'boom' }]);
  });

  it('reports an error in process once, then goes silent for good', () => {
    const { run, msgs } = processor('class { constructor() { this.n = 0; } process(ins, outs) { outs[0].fill(3); if (++this.n === 2) undefinedThing(); } }');
    expect(run()[0][0]).toBe(3);
    expect(peak(run()[0])).toBe(0);
    expect(peak(run()[0])).toBe(0);
    expect(msgs.length).toBe(1);
    expect(msgs[0].error).toMatch(/undefinedThing/);
  });

  it('refuses code that is not a class with process()', () => {
    expect(processor('42').msgs).toEqual([]); // reported on the first block
    const a = processor('42'); a.run();
    expect(a.msgs[0].error).toMatch(/must be a class/);
    const b = processor('class {}'); b.run();
    expect(b.msgs[0].error).toMatch(/no process/);
  });

  it('calls reset() on clear', () => {
    const { dsp, run } = processor('class { constructor() { this.v = 5; } process(ins, outs) { outs[0].fill(this.v); } reset() { this.v = 0; } }');
    expect(run()[0][0]).toBe(5);
    dsp.clear();
    expect(run()[0][0]).toBe(0);
  });

  it('passes the knobs, updated between blocks', () => {
    const { run } = processor('class { process(ins, outs, knobs) { outs[0].fill(knobs.d * 10); } }');
    expect(run([], { d: 0.25 })[0][0]).toBeCloseTo(2.5);
    expect(run([], { d: 0.5 })[0][0]).toBeCloseTo(5);
  });
});

describe('the syntax check', () => {
  it('passes good code and names the mistake in bad code', () => {
    expect(syntaxError(STARTER_SCRIPT)).toBeNull();
    expect(syntaxError('class { process( { }')).toMatch(/./);
    expect(syntaxError('  ')).toMatch(/empty/);
  });

  it('only compiles the code, never runs it', () => {
    (globalThis as Record<string, unknown>).__ran = false;
    expect(syntaxError('class { static { globalThis.__ran = true; } process() {} }')).toBeNull();
    expect((globalThis as Record<string, unknown>).__ran).toBe(false);
  });
});

describe('processor names', () => {
  it('are the same for the same code and differ for different code', () => {
    expect(scriptName('abc')).toBe(scriptName('abc'));
    expect(scriptName('abc')).not.toBe(scriptName('abd'));
  });
});

describe('the example scripts', () => {
  it('have no syntax error and run without one', () => {
    for (const ex of SCRIPT_EXAMPLES) {
      expect(syntaxError(ex.code), ex.name).toBeNull();
      const { run, msgs } = processor(ex.code);
      for (let b = 0; b < 50; b++) run([filled(1), filled(b % 20 < 10 ? 10 : 0)], { a: 0.5, b: 0.5, c: 0.5, d: 0.5 });
      expect(msgs, ex.name).toEqual([]);
    }
  });

  it('make sound: the sine plays, the string rings after a gate, the crusher passes its input on', () => {
    const code = (n: string) => SCRIPT_EXAMPLES.find(e => e.name === n)!.code;
    const sine = processor(code('Sine oscillator'));
    expect(peak(sine.run([filled(0)], { a: 0.5, b: 1 })[0])).toBeGreaterThan(1);
    const pluck = processor(code('Plucked string'));
    expect(peak(pluck.run([filled(0), filled(0)], { a: 0.5, b: 0.5, c: 1 })[0])).toBe(0);
    expect(peak(pluck.run([filled(0), filled(10)], { a: 0.5, b: 0.5, c: 1 })[0])).toBeGreaterThan(0.5);
    const crush = processor(code('Bit crusher'));
    expect(peak(crush.run([filled(3)], { a: 1, b: 0, c: 1 })[0])).toBeCloseTo(3, 1);
  });
});

/** Runs blocks of a processor with fixed inputs and knobs; returns each output joined over all blocks. */
function render(code: string, blocks: number, inputs: Float32Array[], knobs: Record<string, number>) {
  const { run, msgs } = processor(code);
  const outs = Array.from({ length: 4 }, () => new Float32Array(blocks * N));
  for (let b = 0; b < blocks; b++) run(inputs, knobs).forEach((o, i) => outs[i].set(o, b * N));
  expect(msgs).toEqual([]);
  return outs;
}
/** The frequency of a signal in Hz, from its rising zero crossings. */
function frequency(a: Float32Array) {
  const ups: number[] = [];
  for (let i = 1; i < a.length; i++) if (a[i - 1] < 0 && a[i] >= 0) ups.push(i);
  return ((ups.length - 1) * SR) / (ups[ups.length - 1] - ups[0]);
}
/** The RMS level of a signal, skipping the first quarter while a filter settles. */
const rms = (a: Float32Array) => {
  const s = a.subarray(a.length >> 2);
  return Math.sqrt(s.reduce((m, x) => m + x * x, 0) / s.length);
};
/** A sine of hz at amplitude 5 V, blocks blocks long, as N-sample input arrays. */
const sine = (hz: number, blocks: number) => Array.from({ length: blocks }, (_, b) =>
  Float32Array.from({ length: N }, (_, i) => 5 * Math.sin((2 * Math.PI * hz * (b * N + i)) / SR)));

describe('the plucked string', () => {
  it('dies away to exact silence, and rings again on the next pluck', () => {
    const code = SCRIPT_EXAMPLES.find(e => e.name === 'Plucked string')!.code;
    const { run, msgs } = processor(code);
    const knobs = { a: 0, b: 0.5, c: 1 };
    expect(peak(run([filled(0), filled(10)], knobs)[0])).toBeGreaterThan(0.5);
    let last = 1;
    for (let b = 0; b < 2000; b++) last = peak(run([filled(0), filled(0)], knobs)[0]);
    expect(last).toBe(0);
    expect(peak(run([filled(0), filled(10)], knobs)[0])).toBeGreaterThan(0.5);
    expect(msgs).toEqual([]);
  });
});

describe('the morphing oscillator', () => {
  const knobs = { a: 0.5, b: 0, c: 0, d: 0 };
  it('follows 1 V per octave from C4, and its sub plays an octave below', () => {
    const c4 = render(MORPH_OSC, 60, [filled(0)], knobs), c5 = render(MORPH_OSC, 60, [filled(1)], knobs);
    expect(frequency(c4[2])).toBeCloseTo(261.63, 0);
    expect(frequency(c5[2])).toBeCloseTo(523.25, 0);
    expect(frequency(c4[1])).toBeCloseTo(130.81, 0);
  });
  it('plays at full level on all four outputs, and knob A tunes it an octave up', () => {
    const outs = render(MORPH_OSC, 30, [filled(0)], { ...knobs, b: 0.6, c: 0.5 });
    for (const o of outs) expect(peak(o)).toBeGreaterThan(4);
    expect(frequency(render(MORPH_OSC, 60, [filled(0)], { ...knobs, a: 1 })[2])).toBeCloseTo(523.25, 0);
  });
});

describe('the multimode filter', () => {
  /** Feeds a 5 V sine of hz to the filter, cutoff knob at 1 kHz, and returns each output's RMS level. */
  function levels(hz: number) {
    const { run, msgs } = processor(MULTI_FILTER);
    const blocks = 80, sum = [0, 0, 0, 0], start = blocks / 4;
    sine(hz, blocks).forEach((x, b) => {
      const o = run([x], { a: Math.log2(1000 / 20) / Math.log2(1000), b: 0.2, c: 0, d: 0 });
      if (b >= start) o.forEach((a, i) => { sum[i] += a.reduce((m, v) => m + v * v, 0); });
    });
    expect(msgs).toEqual([]);
    return sum.map(s => Math.sqrt(s / ((blocks - start) * N)));
  }
  it('passes lows on Out 1 and highs on Out 3, peaks at the cutoff on Out 2 and cuts it on Out 4', () => {
    const low = levels(100), mid = levels(1000), high = levels(10000);
    expect(low[0]).toBeGreaterThan(5 * low[2]);       // low-pass keeps the low tone, high-pass drops it
    expect(high[2]).toBeGreaterThan(5 * high[0]);     // and the other way round for a high tone
    expect(mid[1]).toBeGreaterThan(2 * low[1]);       // band-pass is loudest at the cutoff
    expect(mid[1]).toBeGreaterThan(2 * high[1]);
    expect(mid[3]).toBeLessThan(0.5 * low[3]);        // notch is quietest there
  });
  it('mixes In 4 with In 1, and opens with the cutoff CV on In 2', () => {
    const x = sine(5000, 40);
    const run = (ins: (b: number) => Float32Array[], knobs: Record<string, number>) => {
      const { run } = processor(MULTI_FILTER);
      const out = new Float32Array(40 * N);
      for (let b = 0; b < 40; b++) out.set(run(ins(b), knobs)[0], b * N);
      return rms(out);
    };
    const dark = { a: 0.2, b: 0, c: 0, d: 1 };
    const shut = run(b => [x[b]], dark), opened = run(b => [x[b], filled(5)], dark);
    expect(opened).toBeGreaterThan(5 * shut);                                         // +5 V: five octaves up
    expect(run(b => [filled(0), filled(0), filled(0), x[b]], dark)).toBeCloseTo(shut, 3); // In 4 is heard like In 1
  });
});

describe('scripts in patches', () => {
  /** A patch with a SCRIPT module whose code is code, and a VCO. */
  const withScript = (code = 'class { process() {} }'): Patch => ({ modules: [{ ...makeModule('script', 's'), code }, makeModule('vco', 'v')], cables: [] });

  it('keep their code through saving and loading', () => {
    const p = sanitize(JSON.parse(JSON.stringify(withScript('class { process(i, o) { o[0].fill(1); } }'))))!;
    expect(p.modules[0].code).toBe('class { process(i, o) { o[0].fill(1); } }');
  });

  it('are found and bypassed at every level, the rest left alone', () => {
    const p = withScript();
    expect(playsScripts(p)).toBe(true);
    const nested = makeSub(p, ['s'], 'S', 'sub');
    expect(playsScripts(nested)).toBe(true);
    const off = bypassScripts(nested);
    expect(playsScripts(off)).toBe(false);
    expect(off.modules.find(m => m.id === 'sub')!.sub!.patch.modules[0].bypass).toBe(true);
    expect(off.modules.find(m => m.id === 'v')!.bypass).toBeUndefined();
    expect(bypassScripts(off)).toBe(off);
  });
});
