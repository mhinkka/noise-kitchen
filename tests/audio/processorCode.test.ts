import { describe, expect, it } from 'vitest';
import { processorCode, type DspSource } from '../../src/audio/DspModule';

/** What the audio thread would have of a processor's code: the processor, and a port to it. */
function run(dsp: DspSource) {
  let made: (new (o: object) => { process(i: unknown[], o: Float32Array[][], p: object): boolean; dsp: unknown; port: { onmessage(e: { data: unknown }): void } }) | undefined;
  class Processor { port = { onmessage() {}, postMessage() {} }; }
  new Function('AudioWorkletProcessor', 'registerProcessor', 'sampleRate', processorCode(dsp, 'x'))(Processor, (_: string, c: typeof made) => { made = c; }, 48000);
  const p = new made!({ processorOptions: { level: 1 } });
  return { p, block: (awake = 1) => { const out = [new Float32Array(128)]; return { on: p.process([[]], [out], { awake: [awake] }), first: out[0][0] }; } };
}

describe('processorCode', () => {
  const dsp = { source: 'class { constructor() { this.p = { level: 0 }; } process(ins, l) { l.fill(this.p.level); } clear() { this.p.level = 0; } }' };

  it('goes on as long as its module is there, also at rest', () => {
    const { p, block } = run(dsp);
    expect(block()).toEqual({ on: true, first: 1 });
    p.port.onmessage({ data: { level: 0.5 } });
    expect([block(), block(0)]).toEqual([{ on: true, first: 0.5 }, { on: true, first: 0 }]);
  });

  it('ends with its module and lets go of its sound, or the browser would keep it for as long as the sound is on', () => {
    for (const awake of [1, 0]) {
      const { p, block } = run(dsp);
      p.port.onmessage({ data: 'end' });
      p.port.onmessage({ data: { level: 1 } });
      expect([block(awake).on, p.dsp]).toEqual([false, null]);
    }
  });
});
