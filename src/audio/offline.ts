// Offline rendering: plays a patch into an OfflineAudioContext, which computes audio as fast as the
// computer can instead of in real time. Used to export audio files and to measure how heavy a patch is.
import { playedPatch } from '../core/bypass';
import type { Patch } from '../core/types';
import { Engine } from './Engine';

/** Options for renderPatch. */
export interface RenderOptions {
  sampleRate: number;
  /** Called now and then with how much is done, 0–1. */
  onProgress?(done: number): void;
  /** Checked at every pause: when it returns true, rendering stops and renderPatch rejects. */
  cancelled?(): boolean;
}

/** Thrown by renderPatch when cancelled. */
export class RenderCancelled extends Error {
  constructor() { super('Rendering was cancelled.'); }
}

/** A fresh engine on an offline context, playing the patch, with every sample and worklet loaded. */
async function offlineEngine(patch: Patch, seconds: number, sampleRate: number) {
  const ctx = new OfflineAudioContext({ numberOfChannels: 2, length: Math.max(1, Math.ceil(seconds * sampleRate)), sampleRate });
  const engine = new Engine(ctx);
  engine.sync(playedPatch(patch));
  await engine.settled();
  return { ctx, engine };
}

/**
 * Renders `seconds` of the patch, as heard through its AUDIO modules and the master limiter, from the
 * moment it starts: sequencers and clocks run from their first step. Rendering pauses every few
 * milliseconds of audio so modules can schedule notes, exactly as the live clock does.
 */
export async function renderPatch(patch: Patch, seconds: number, o: RenderOptions): Promise<AudioBuffer> {
  const { ctx, engine } = await offlineEngine(patch, seconds, o.sampleRate);
  const step = Engine.TICK;
  let stop = false;
  // Each pause runs the module clock, then books the next pause before rendering goes on
  const pauseAt = (t: number) => {
    if (t >= seconds) return;
    ctx.suspend(t).then(() => {
      if (o.cancelled?.()) stop = true;
      if (!stop) {
        engine.tick();
        o.onProgress?.(t / seconds);
        pauseAt(t + step);
      }
      void ctx.resume();
    });
  };
  engine.tick();
  pauseAt(step);
  const buf = await ctx.startRendering();
  if (stop) throw new RenderCancelled();
  o.onProgress?.(1);
  return buf;
}

/** How long a patch takes to compute, as a share of real time, for a render of `seconds` without the module clock. */
async function costOf(patch: Patch, seconds: number, sampleRate: number) {
  const { ctx } = await offlineEngine(patch, seconds, sampleRate);
  const t0 = performance.now();
  await ctx.startRendering();
  return (performance.now() - t0) / 1000 / seconds;
}

/** Length of audio rendered for one load reading, in seconds: long enough to time, short enough not to be felt. */
const PROBE = 0.5;

/**
 * Roughly how much of the computer's real-time audio budget the patch uses: 0.25 means a quarter. It
 * times a short offline render of the whole patch, so it measures the same audio code the live sound runs.
 */
export async function measureLoad(patch: Patch, sampleRate: number) {
  return costOf(patch, PROBE, sampleRate);
}

/**
 * The load of each module on its own, heaviest first, measured by rendering it alone and taking away
 * the cost of an empty rack. Modules that only work on what is patched into them show their idle cost.
 */
export async function measureModules(patch: Patch, sampleRate: number, cancelled?: () => boolean) {
  const empty = await costOf({ modules: [], cables: [] }, PROBE, sampleRate);
  const out: { id: string; load: number }[] = [];
  for (const m of patch.modules) {
    if (cancelled?.()) break;
    if (m.bypass) continue;
    out.push({ id: m.id, load: Math.max(0, (await costOf({ modules: [m], cables: [] }, PROBE, sampleRate)) - empty) });
  }
  return out.sort((a, b) => b.load - a.load);
}
