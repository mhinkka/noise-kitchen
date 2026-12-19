// Restarting the audio (Engine.renew): the rack is built again, the same, on a fresh audio context.
import { beforeAll, describe, expect, it } from 'vitest';
import { FakeContext, installFakeAudio } from './fakeAudio';
import { voicePatch } from '../fixtures';
import type { Engine as EngineType } from '../../src/audio/Engine';

let Engine: typeof EngineType;
beforeAll(async () => {
  installFakeAudio();
  ({ Engine } = await import('../../src/audio/Engine'));
});

/** A running engine playing the voice patch, its context, and the patch. */
function playing() {
  const engine = new Engine(), patch = voicePatch();
  engine.sync(patch);
  return { engine, patch, old: engine.ctx as unknown as FakeContext };
}

/** The audio context a module of engine builds on. */
const ctxOf = (engine: EngineType, id: string) => (engine.get(id) as unknown as { ctx: unknown } | undefined)?.ctx;

describe('Engine.renew', () => {
  it('builds every module again on a new context and closes the old one', async () => {
    const { engine, patch, old } = playing();
    await engine.renew();
    expect(engine.ctx).not.toBe(old);
    expect(old.state).toBe('closed');
    for (const m of patch.modules) {
      expect(engine.get(m.id)).toBeDefined();
      expect(ctxOf(engine, m.id)).toBe(engine.ctx);
    }
  });

  it('takes nothing of the old context along: every module node there is let go', async () => {
    const { engine, old } = playing();
    const before = old.nodes.length;
    await engine.renew();
    expect(old.nodes.length).toBe(before); // nothing more was made on the old context
    // The output chain (limiter, silent sink) dies with the closed context; all the rest is disconnected
    const kept = old.nodes.filter(n => !n.disconnected && n !== old.destination);
    expect(kept.length).toBeLessThanOrEqual(2);
    expect(old.nodes.filter(n => n.started && !n.stopped && !n.disconnected)).toEqual([]);
  });

  it('plugs the cables in again on the new context', async () => {
    const { engine } = playing();
    const wired = (ctx: FakeContext) => ctx.nodes.reduce((n, x) => n + x.connections.length, 0);
    const first = wired(engine.ctx as unknown as FakeContext);
    await engine.renew();
    expect(wired(engine.ctx as unknown as FakeContext)).toBe(first);
  });

  it('keeps knob settings: the modules are built from the last patch synced', async () => {
    const { engine, patch } = playing();
    const turned = { ...patch, modules: patch.modules.map(m => m.id === 'vcf' ? { ...m, params: { ...m.params, cutoff: 2000 } } : m) };
    engine.sync(turned);
    await engine.renew();
    const vcf = engine.get('vcf') as unknown as { params?: Record<string, number> };
    expect(engine['patch' as keyof EngineType]).toBe(turned);
    if (vcf.params) expect(vcf.params.cutoff).toBe(2000);
  });

  it('moves to a sample rate not used before, each time', async () => {
    const { engine } = playing();
    const rates = [engine.ctx.sampleRate];
    for (let i = 0; i < 3; i++) { await engine.renew(); rates.push(engine.ctx.sampleRate); }
    expect(new Set(rates).size).toBe(4);
  });

  it('stays off when sound was switched off', async () => {
    const { engine } = playing();
    engine.setOn(false);
    await engine.renew();
    await Promise.resolve();
    expect((engine.ctx as unknown as FakeContext).state).toBe('suspended');
  });

  it('keeps telling subscribers about the new context, not the old', async () => {
    const { engine, old } = playing();
    let calls = 0;
    engine.subscribe(() => calls++);
    await engine.renew();
    const afterRenew = calls;
    expect(afterRenew).toBeGreaterThan(0);
    await (old as unknown as { resume(): Promise<void> }).resume(); // closed: no change, and not listened to anyway
    await (engine.ctx as unknown as FakeContext).suspend();
    expect(calls).toBe(afterRenew + 1);
  });
});

describe('restart after the page was away (iPad, iPhone)', () => {
  /** An output delay watch on a fresh engine, as the iPad has it. */
  const watch = () => {
    const { engine } = playing();
    return { engine, delay: engine.outputDelay! };
  };

  it('waits for the first touch after a long absence, then restarts on a new context', async () => {
    const { engine, delay } = watch();
    const before = engine.ctx;
    delay.visibility('hidden', 1000);
    delay.visibility('visible', 61000);
    expect(delay.report().pending).toEqual({ reason: 'wake', delay: null });
    expect(engine.ctx).toBe(before); // nothing yet: new audio may only start from a touch
    engine.gesture();
    await new Promise(r => setTimeout(r, 400));
    expect(engine.ctx).not.toBe(before);
    const last = delay.report().restarts[0];
    expect(last.reason).toBe('wake');
    expect(last.to).not.toBe(last.from); // a fresh sample rate
    expect(delay.report().pending).toBeNull();
  });

  it('leaves a short glance away alone', () => {
    const { delay } = watch();
    delay.visibility('hidden', 1000);
    delay.visibility('visible', 2500);
    expect(delay.report().pending).toBeNull();
  });

  it('does nothing when Keep the sound in time is off', () => {
    const { delay } = watch();
    delay.auto = false;
    delay.visibility('hidden', 1000);
    delay.visibility('visible', 61000);
    expect(delay.report().pending).toBeNull();
  });

  it('records a restart by hand', async () => {
    const { delay } = watch();
    await delay.restart();
    expect(delay.report().restarts[0]).toMatchObject({ reason: 'hand', delay: null });
  });
});
