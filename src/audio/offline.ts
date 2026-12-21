// Offline rendering: plays a patch into an OfflineAudioContext, which computes audio as fast as the
// computer can instead of in real time. Used to export audio files and to measure how heavy a patch is.
import { enginePatch } from '../core/bypass';
import type { Song } from '../core/song';
import { cutSong } from '../core/songShare';
import { secondsBetween } from '../core/songTime';
import type { Patch } from '../core/types';
import { Engine } from './Engine';

/** Options for rendering. */
export interface RenderOptions {
  sampleRate: number;
  /** Called now and then with how much is done, 0–1. */
  onProgress?(done: number): void;
  /** Checked at every pause: when it returns true, rendering stops and the promise rejects. */
  cancelled?(): boolean;
}

/** Thrown when rendering is cancelled. */
export class RenderCancelled extends Error {
  constructor() { super('Rendering was cancelled.'); }
}

/** A fresh engine on an offline context, given its modules by `load`, with every sample and worklet loaded. */
async function offlineEngine(load: (e: Engine) => void, seconds: number, sampleRate: number) {
  const ctx = new OfflineAudioContext({ numberOfChannels: 2, length: Math.max(1, Math.ceil(seconds * sampleRate)), sampleRate });
  const engine = new Engine(ctx);
  load(engine);
  await engine.settled();
  return { ctx, engine };
}

/** Loads one rack into an engine. */
const rack = (patch: Patch) => (e: Engine) => e.sync(enginePatch(patch));

/**
 * Renders `seconds` of what `load` gives the engine, from the moment it starts. Rendering pauses every few
 * milliseconds of audio so modules can schedule notes, exactly as the live clock does.
 */
async function render(load: (e: Engine) => void, seconds: number, o: RenderOptions) {
  const { ctx, engine } = await offlineEngine(load, seconds, o.sampleRate);
  const step = Engine.TICK;
  let stop = false;
  // Each pause runs the module clock, then books the next pause before rendering goes on
  const pauseAt = (t: number) => {
    if (t * o.sampleRate >= ctx.length - 1) return; // at the very end there is nothing left to pause for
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
  return { buf, engine };
}

/**
 * Renders `seconds` of the patch, as heard through its AUDIO modules and the master limiter: sequencers and
 * clocks run from their first step.
 */
export const renderPatch = async (patch: Patch, seconds: number, o: RenderOptions) => (await render(rack(patch), seconds, o)).buf;

/** How much longer than the song a render of it is, in seconds: more than it takes the transport to start. */
const START = 0.1;
/** How late the master limiter lets sound out, in seconds: browsers' compressors look this far ahead. */
const LIMITER_DELAY = 0.006;

/**
 * Renders a song between two beats, with all its tracks as they are mixed, and then `tail` seconds of what
 * rings on. The file begins exactly on the first beat and the notes end at the last, so a loop rendered
 * without a tail can be repeated.
 */
export async function renderSong(song: Song, { from, to, tail }: { from: number; to: number; tail: number }, o: RenderOptions): Promise<AudioBuffer> {
  const seconds = secondsBetween(song, from, to) + tail;
  const { buf, engine } = await render(e => {
    e.syncSong(cutSong(song, to));
    e.transport.seek(from);
    e.transport.play(0, to);
  }, seconds + START, o);
  // The transport starts a moment after Play, and the limiter holds the sound back: both are left out of the file
  const skip = Math.round(((engine.transport.startsAt ?? 0) + LIMITER_DELAY) * o.sampleRate), length = Math.max(1, Math.round(seconds * o.sampleRate));
  const out = new AudioBuffer({ numberOfChannels: buf.numberOfChannels, length, sampleRate: o.sampleRate });
  for (let c = 0; c < buf.numberOfChannels; c++) out.copyToChannel(buf.getChannelData(c).subarray(skip, skip + length), c);
  return out;
}

/** The end of the measurement under way, if any. */
let measuring: Promise<unknown> = Promise.resolve();

/** Runs one measurement after another, as two at once would each count the other's work as their own. */
function inTurn<T>(measure: () => Promise<T>): Promise<T> {
  const mine = measuring.then(measure);
  measuring = mine.catch(() => { /* the one who asked is told */ });
  return mine;
}

/** How long a patch takes to compute with every voice sounding, as a share of real time, for a render of `seconds` without the module clock. */
const costOf = (patch: Patch, seconds: number, sampleRate: number) => inTurn(async () => {
  const { ctx } = await offlineEngine(e => { e.neverRest(); rack(patch)(e); }, seconds, sampleRate);
  const t0 = performance.now();
  await ctx.startRendering();
  return (performance.now() - t0) / 1000 / seconds;
});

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
