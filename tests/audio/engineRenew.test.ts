// Restarting the audio (Engine.renew): the rack is built again, the same, on a fresh audio context.
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { FakeContext, installFakeAudio, renewed } from './fakeAudio';
import { voicePatch } from '../fixtures';
import { addTrack, engineId, songFromPatch } from '../../src/core/song';
import { build } from '../../src/presetKit';
import type { Engine as EngineType } from '../../src/audio/Engine';

let Engine: typeof EngineType;
let OutputDelay: typeof import('../../src/audio/outputDelay').OutputDelay;
beforeAll(async () => {
  installFakeAudio();
  ({ Engine } = await import('../../src/audio/Engine'));
  ({ OutputDelay } = await import('../../src/audio/outputDelay'));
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
  it('builds every module and cable again on a new context, and lets go of all of the old one', async () => {
    const { engine, patch, old } = playing();
    await engine.settled(); // modules with a worklet make their node once it has loaded
    const before = old.nodes.length;
    const wired = (ctx: FakeContext) => ctx.nodes.reduce((n, x) => n + x.connections.length, 0), first = wired(old);
    await renewed(engine);
    await engine.settled();
    expect(engine.ctx).not.toBe(old);
    for (const m of patch.modules) {
      expect(engine.get(m.id)).toBeDefined();
      expect(ctxOf(engine, m.id)).toBe(engine.ctx);
    }
    expect(wired(engine.ctx as unknown as FakeContext)).toBe(first);

    expect(old.state).toBe('closed');
    expect(old.nodes.length).toBe(before); // nothing more was made on the old context
    // The output chain (limiter, silent sink) dies with the closed context; all the rest is disconnected
    const kept = old.nodes.filter(n => !n.disconnected && n !== old.destination);
    expect(kept.length).toBeLessThanOrEqual(2);
    expect(old.nodes.filter(n => n.started && !n.stopped && !n.disconnected)).toEqual([]);
  });

  it('keeps knob settings: the modules are built from the last patch synced', async () => {
    const { engine, patch } = playing();
    const turned = { ...patch, modules: patch.modules.map(m => m.id === 'vcf' ? { ...m, params: { ...m.params, cutoff: 2000 } } : m) };
    engine.sync(turned);
    await renewed(engine);
    const vcf = engine.get('vcf') as unknown as { params?: Record<string, number> };
    expect(engine['patch' as keyof EngineType]).toBe(turned);
    if (vcf.params) expect(vcf.params.cutoff).toBe(2000);
  });

  it('moves to a sample rate not used before, each time', async () => {
    const { engine } = playing();
    const rates = [engine.ctx.sampleRate];
    for (let i = 0; i < 3; i++) { await renewed(engine); rates.push(engine.ctx.sampleRate); }
    expect(new Set(rates).size).toBe(4);
  });

  it('stays off when sound was switched off', async () => {
    const { engine } = playing();
    engine.setOn(false);
    await renewed(engine);
    await Promise.resolve();
    expect((engine.ctx as unknown as FakeContext).state).toBe('suspended');
  });

  it('keeps telling subscribers about the new context, not the old', async () => {
    const { engine, old } = playing();
    let calls = 0;
    engine.subscribe(() => calls++);
    await renewed(engine);
    const afterRenew = calls;
    expect(afterRenew).toBeGreaterThan(0);
    await (old as unknown as { resume(): Promise<void> }).resume(); // closed: no change, and not listened to anyway
    await (engine.ctx as unknown as FakeContext).suspend();
    expect(calls).toBe(afterRenew + 1);
  });
});

describe('restart when the app opens or comes back (iPad, iPhone)', () => {
  beforeEach(() => { vi.useFakeTimers(); });
  afterEach(() => { vi.useRealTimers(); });

  /** An engine whose page came back after a minute away. */
  const back = () => {
    const { engine } = playing(), delay = engine.outputDelay!;
    delay.visibility('hidden', 1000);
    delay.visibility('visible', 61000);
    return { engine, delay };
  };

  it('asks for a restart at the first tap after the app opens', () => {
    const { engine } = playing();
    const delay = new OutputDelay({ get ctx() { return engine.ctx as AudioContext; }, renew: () => engine.renew() }, () => true, true);
    expect(delay.report().pending).toEqual({ reason: 'wake', delay: null });
  });

  it('after coming back, restarts at the end of a tap, as the button does, not as the touch starts', async () => {
    const { engine, delay } = back();
    const before = engine.ctx;
    expect(delay.report().pending).toEqual({ reason: 'wake', delay: null });
    engine.gesture(false); // a touch starting: iOS would not let new sound start here
    await vi.advanceTimersByTimeAsync(1000);
    expect(engine.ctx).toBe(before);
    engine.gesture(true); // the tap ends, or a click
    await vi.advanceTimersByTimeAsync(1000);
    expect(engine.ctx).not.toBe(before);
    const last = delay.report().restarts[0];
    expect(last.reason).toBe('wake');
    expect(last.to).not.toBe(last.from);
    expect(delay.report().pending).toBeNull();
  });

  it('leaves a short glance away alone', () => {
    const { engine } = playing(), delay = engine.outputDelay!;
    delay.visibility('hidden', 1000);
    delay.visibility('visible', 2500);
    expect(delay.report().pending).toBeNull();
  });

  it('does nothing when Keep the sound in time is off', () => {
    const { engine } = playing(), delay = engine.outputDelay!;
    delay.auto = false;
    delay.visibility('hidden', 1000);
    delay.visibility('visible', 61000);
    expect(delay.report().pending).toBeNull();
  });

  it('waits while the audio may not restart (sound switched off)', async () => {
    const { engine, delay } = back();
    engine.setOn(false);
    engine.gesture(true);
    await vi.advanceTimersByTimeAsync(1000);
    expect(delay.report().restarts).toEqual([]);
    expect(delay.report().pending?.reason).toBe('wake');
  });

  it('records a restart by hand', async () => {
    const { engine } = playing(), delay = engine.outputDelay!;
    const done = delay.restart();
    await vi.advanceTimersByTimeAsync(500);
    await done;
    expect(delay.report().restarts[0]).toMatchObject({ reason: 'hand', delay: null });
  });
});

describe('a restart and the song', () => {
  it('plays what the song was changed to during the pause, on the new context alone', async () => {
    const engine = new Engine(), song = songFromPatch(voicePatch());
    engine.syncSong(song);
    vi.useFakeTimers();
    try {
      const done = engine.renew();
      await vi.advanceTimersByTimeAsync(0); // the old context is closed, the pause goes on
      const changed = addTrack(song, voicePatch());
      engine.syncSong(changed);
      await vi.advanceTimersToNextTimerAsync();
      await done;
      for (const t of changed.tracks) for (const m of t.instrument.modules) expect(ctxOf(engine, engineId(t.id, m.id)), `${t.id} ${m.id}`).toBe(engine.ctx);
    } finally { vi.useRealTimers(); }
  });

  it('plays at once after the playhead was moved during the pause, however long the old clock had run', async () => {
    const engine = new Engine();
    engine.syncSong(songFromPatch(voicePatch()));
    (engine.ctx as unknown as FakeContext).currentTime = 3600;
    vi.useFakeTimers();
    try {
      const done = engine.renew();
      await vi.advanceTimersByTimeAsync(0);
      engine.transport.seek(0);
      await vi.advanceTimersToNextTimerAsync();
      await done;
    } finally { vi.useRealTimers(); }
    engine.transport.play();
    engine.tick();
    expect(engine.transport.startsAt).toBeLessThan(1);
  });

  it('still takes recordings through the instruments that have an INPUT', async () => {
    const engine = new Engine(), song = songFromPatch(build([['mic', 'input'], ['out', 'audio']], 'mic.l>out.l'));
    engine.syncSong(song);
    const through = () => (engine['buses' as keyof EngineType] as unknown as Map<string, { through: boolean }>).get(song.tracks[0].id)!.through;
    expect(through()).toBe(true);
    await renewed(engine);
    expect(through()).toBe(true);
  });
});
