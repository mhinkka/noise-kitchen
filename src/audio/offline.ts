// Offline rendering: plays a patch into an OfflineAudioContext, which computes audio as fast as the
// computer can instead of in real time. Used to export audio files and to measure how heavy a patch is.
import { enginePatch } from '../core/bypass';
import { FROZEN_TAIL, type FrozenPart } from '../core/freeze';
import type { Song } from '../core/song';
import { cutSong } from '../core/songShare';
import { secondsBetween } from '../core/songTime';
import { peakOf } from '../core/loudness';
import type { LoadRange } from '../core/soundLoad';
import type { Patch } from '../core/types';
import { Engine } from './Engine';
import { limited, LIMITER_DELAY } from './limiter';
import { renderWithClock } from './renderClock';

/** Options for rendering. */
export interface RenderOptions {
  sampleRate: number;
  /** Called now and then with how much is done, 0–1. */
  onProgress?(done: number): void;
  /** Checked at every pause: when it returns true, rendering stops and the promise rejects. */
  cancelled?(): boolean;
  /** How far apart the ticks of the module clock are, in seconds, if not as in the live sound: at most half of what modules schedule ahead. */
  step?: number;
  /** Told how high the mix peaks before the limiter at the output, 1 being full scale. */
  onMix?(peak: number): void;
}

/** Thrown when rendering is cancelled. */
export class RenderCancelled extends Error {
  constructor() { super('Rendering was cancelled.'); }
}

/** A fresh engine on an offline context, given its modules by `load`, with every sample and worklet loaded. */
async function offlineEngine(load: (e: Engine) => void, seconds: number, sampleRate: number, channels = 2) {
  const ctx = new OfflineAudioContext({ numberOfChannels: channels, length: Math.max(1, Math.ceil(seconds * sampleRate)), sampleRate });
  const engine = new Engine(ctx);
  load(engine);
  await engine.settled();
  return { ctx, engine };
}

/** Loads one rack into an engine. */
const rack = (patch: Patch) => (e: Engine) => e.sync(enginePatch(patch));

/**
 * Renders `seconds` of what `load` gives the engine, from the moment it starts. Every few
 * milliseconds of audio, modules schedule their notes, exactly as with the live clock (see renderClock.ts).
 * What comes out has not been through the master limiter yet: that is done with `limited`. startsAt: when the transport started, in seconds.
 */
async function render(load: (e: Engine) => void, seconds: number, o: RenderOptions, channels?: number) {
  const { ctx, engine } = await offlineEngine(e => { e.bypassLimiter(); load(e); }, seconds, o.sampleRate, channels);
  let stop = false;
  const buf = await renderWithClock(ctx, o.step ?? Engine.TICK, t => {
    if (o.cancelled?.()) stop = true;
    if (!stop) {
      engine.tick();
      o.onProgress?.(t / seconds);
    }
    return !stop;
  });
  const startsAt = engine.transport.startsAt ?? 0;
  engine.dispose();
  if (stop) throw new RenderCancelled();
  o.onProgress?.(1);
  o.onMix?.(peakOf(Array.from({ length: buf.numberOfChannels }, (_, c) => buf.getChannelData(c))));
  return { buf, startsAt };
}

/**
 * Renders `seconds` of the patch, as heard through its AUDIO modules and the master limiter: sequencers and
 * clocks run from their first step.
 */
export const renderPatch = async (patch: Patch, seconds: number, o: RenderOptions) => limited((await render(rack(patch), seconds, o)).buf);

/** How much longer than the song a render of it is, in seconds: more than it takes the transport to start. */
const START = 0.1;

/**
 * Renders a song between two beats, with all its tracks as they are mixed, and then `tail` seconds of what
 * rings on. The file begins exactly on the first beat and the notes end at the last, so a loop rendered
 * without a tail can be repeated.
 */
export async function renderSong(song: Song, { from, to, tail }: { from: number; to: number; tail: number }, o: RenderOptions): Promise<AudioBuffer> {
  const seconds = secondsBetween(song, from, to) + tail;
  const { buf, startsAt } = await render(e => {
    e.syncSong(cutSong(song, to));
    e.transport.seek(from);
    e.transport.play(0, to);
  }, seconds + START, o);
  // The transport starts a moment after Play, and the limiter holds the sound back: both are left out of the file
  const skip = Math.round((startsAt + LIMITER_DELAY) * o.sampleRate), length = Math.max(1, Math.round(seconds * o.sampleRate));
  return limited(buf, skip, length);
}

/** Records a track's instrument for playing it frozen (core/freeze.ts): from the first beat, with what rings on. */
export const renderFrozen = ({ song, to }: FrozenPart, o: RenderOptions) => renderAlone({ song, start: 0, to, tail: FROZEN_TAIL }, o);

/**
 * Records a song that is one track by itself, for playing it in that track's place: from beat `start` to `to`, with `tail` seconds of what rings
 * on, and without the limiter, which the whole song goes through anyway. In turn with measurements, which would otherwise count its work as the song's.
 */
export const renderAlone = (part: AlonePart, o: RenderOptions) => inTurn(() => renderAtOnce(part, o));

/** What is rendered by itself. */
interface AlonePart { song: Song; start: number; to: number; tail: number }
/** The same without waiting for anything, for rendering several at a time. */
export async function renderAtOnce(part: AlonePart, o: RenderOptions) { return (await renderParts(part, o))[0]; }

/** The same for the tracks of a song apart from each other, in their order: all in one audio context, which costs far less memory than one for each. At most 16 of them, as browsers take 32 channels. */
export const renderTracksApart = (part: AlonePart, o: RenderOptions) => renderParts(part, o, true);

/** Renders a stretch of a song, mixed or with its tracks apart, and gives the sound of each. */
async function renderParts({ song, start, to, tail }: AlonePart, o: RenderOptions, apart = false) {
  const seconds = secondsBetween(song, start, to) + tail, count = apart ? song.tracks.length : 1;
  const { buf, startsAt } = await render(e => { e.syncSong(song); if (apart) e.separateTracks(); e.transport.seek(start); e.transport.play(0, to); }, seconds + START, o, 2 * count);
  const skip = Math.round(startsAt * o.sampleRate), length = Math.round(seconds * o.sampleRate);
  return Array.from({ length: count }, (_, i) => ({ rate: o.sampleRate, channels: [2 * i, 2 * i + 1].map(c => buf.getChannelData(c).subarray(skip, skip + length)) }));
}

/** The end of the measurement under way, if any. */
let measuring: Promise<unknown> = Promise.resolve();

/** Runs one measurement after another, as two at once would each count the other's work as their own. */
function inTurn<T>(measure: () => Promise<T>): Promise<T> {
  const mine = measuring.then(measure);
  measuring = mine.catch(() => { /* the one who asked is told */ });
  return mine;
}

/**
 * What is timed, in seconds of audio, and what is computed before it without being timed: the code of the modules is slow at first, until the
 * browser has made it fast, which the live sound left behind long ago. Counted in, that alone made a silent song look heavy.
 */
const PROBE = 0.5, WARM_UP = 1;

/**
 * How long a patch takes to compute once it is under way, as a share of real time, without the module clock: with every voice sounding, or,
 * as no note is played, with all that can rest resting.
 */
const costOf = (patch: Patch, sampleRate: number, resting = false) => inTurn(async () => {
  const pauses = 'suspend' in OfflineAudioContext.prototype;
  /** Renders some seconds, and returns how many ms went after the warm-up, or in all where the browser cannot pause a render (Firefox). */
  const time = async (seconds: number) => {
    const { ctx, engine } = await offlineEngine(e => { if (!resting) e.neverRest(); rack(patch)(e); }, seconds, sampleRate);
    let from = performance.now();
    if (pauses && seconds > WARM_UP) void ctx.suspend(WARM_UP).then(() => { from = performance.now(); void ctx.resume(); });
    await ctx.startRendering();
    const took = performance.now() - from;
    engine.dispose();
    return took;
  };
  const whole = await time(WARM_UP + PROBE);
  const spent = pauses ? whole : Math.max(0, whole - await time(WARM_UP));
  return spent / 1000 / PROBE;
});

/** The lower of two timings. Whatever else the computer does can only make one longer, so that one is nearer the truth. */
const steadyCost = async (...of: Parameters<typeof costOf>) => Math.min(await costOf(...of), await costOf(...of));

/**
 * Roughly how much of the computer's real-time audio budget the patch uses: 0.25 means a quarter. It
 * times a short offline render of the whole patch, so it measures the same audio code the live sound runs.
 * steady: times it twice, for a surer figure.
 */
export async function measureLoad(patch: Patch, sampleRate: number, steady = false) {
  return (steady ? steadyCost : costOf)(patch, sampleRate);
}

/** The same with every voice sounding, and with all that can rest resting, as while no note plays. */
export async function measureLoadRange(patch: Patch, sampleRate: number): Promise<LoadRange> {
  return { most: await steadyCost(patch, sampleRate), least: await steadyCost(patch, sampleRate, true) };
}

/**
 * The load of each module on its own, heaviest first, measured by rendering it alone and taking away
 * the cost of an empty rack. Modules that only work on what is patched into them show their idle cost.
 */
export async function measureModules(patch: Patch, sampleRate: number, cancelled?: () => boolean) {
  const empty = await costOf({ modules: [], cables: [] }, sampleRate);
  const out: { id: string; load: number }[] = [];
  for (const m of patch.modules) {
    if (cancelled?.()) break;
    if (m.bypass) continue;
    out.push({ id: m.id, load: Math.max(0, (await costOf({ modules: [m], cables: [] }, sampleRate)) - empty) });
  }
  return out.sort((a, b) => b.load - a.load);
}
