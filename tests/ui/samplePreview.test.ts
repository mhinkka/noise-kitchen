// Which audio output samples are heard through, and what becomes of one that plays when its output goes.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SamplePreview } from '../../src/ui/samples/samplePreview';

class Output extends EventTarget {
  static made: Output[] = [];
  state = 'running'; currentTime = 0; destination = {};
  constructor() { super(); Output.made.push(this); }
  async resume() {}
  async close() { this.state = 'closed'; this.dispatchEvent(new Event('statechange')); }
}
/** A node, knowing what it leads to. */
class Node { to?: Node; constructor(readonly ctx: unknown, readonly opts?: { channelCount?: number }) {} connect(to: Node) { this.to = to; return to; } disconnect() { this.to = undefined; } }
class Limiter extends Node {}
const played: Source[] = [];
class Source extends Node { onended?: () => void; constructor(ctx: unknown) { super(ctx); played.push(this); } start() {} stop() { this.onended?.(); } }
const live = (o: Output, into: unknown = new Node(o)) => ({ ctx: o as unknown as AudioContext, into: into as AudioNode });
const sound = () => ({ duration: 2 }) as AudioBuffer;

beforeEach(() => { Output.made = []; played.length = 0; vi.stubGlobal('AudioContext', Output); vi.stubGlobal('AudioBufferSourceNode', Source); vi.stubGlobal('GainNode', Node); vi.stubGlobal('DynamicsCompressorNode', Limiter); });
afterEach(() => vi.unstubAllGlobals());

describe('hearing a sample', () => {
  it('goes through the output of the song, as it is at each press', async () => {
    const outputs = [new Output(), new Output()];
    let now = 0;
    const p = new SamplePreview(() => live(outputs[now]));
    await p.play(sound, () => {});
    now = 1;
    await p.play(sound, () => {});
    expect(played.map(s => s.ctx)).toEqual(outputs);
    p.close();
    expect(Output.made).toHaveLength(2);
    expect(outputs[1].state).toBe('running');
  });

  it('goes the way of the song, in stereo', async () => {
    const out = new Output(), into = new Node(out);
    await new SamplePreview(() => live(out, into)).play(sound, () => {});
    expect(played[0].to?.opts).toMatchObject({ channelCount: 2, channelCountMode: 'explicit' });
    expect(played[0].to?.to).toBe(into);
  });

  it('opens an output of its own only while the sound is paused, and closes that', async () => {
    const p = new SamplePreview(() => null);
    await p.play(sound, () => {});
    expect(played[0].ctx).toBe(Output.made[0]);
    expect(played[0].to?.to).toBeInstanceOf(Limiter);
    expect(played[0].to?.to?.to).toBe(Output.made[0].destination);
    p.close();
    expect(Output.made[0].state).toBe('closed');
  });

  it('ends when its output is restarted, and stays stopped when stopped by hand', async () => {
    const out = new Output(), ended = vi.fn(), p = new SamplePreview(() => live(out));
    await p.play(sound, ended);
    p.stop();
    expect(ended).not.toHaveBeenCalled();
    await p.play(sound, ended);
    expect(p.place()).toBe(0);
    await out.close();
    expect(ended).toHaveBeenCalledOnce();
    expect(p.place()).toBeNull();
  });
});
