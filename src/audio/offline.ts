// Offline rendering: plays a patch into an OfflineAudioContext, which computes audio as fast as the
// computer can instead of in real time. Used to export audio files and to measure how heavy a patch is.
import { enginePatch } from '../core/bypass';
import { FROZEN_TAIL, type FrozenPart } from '../core/freeze';
import type { Sound } from '../core/sound';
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
  return pairsOf(buf, count, skip, length);
}

/** The sounds that lie side by side in a render, two channels each, without copying them. */
const pairsOf = (buf: AudioBuffer, count: number, skip: number, length: number): Sound[] =>
  Array.from({ length: count }, (_, i) => ({ rate: buf.sampleRate, channels: [2 * i, 2 * i + 1].map(c => buf.getChannelData(c).subarray(skip, skip + length)) }));

/** The most tracks that renderToRead takes at once: browsers take 32 channels. */
export const MOST_READ = 15;

/**
 * Plays a song between two beats for measuring it, before the limiter: the whole mix, and then these tracks, each as it goes into it. All in one
 * audio context, as a tablet has no memory for one for each track (decision 187).
 */
export async function renderToRead(song: Song, { from, to }: { from: number; to: number }, tracks: readonly string[], o: RenderOptions): Promise<Sound[]> {
  const seconds = secondsBetween(song, from, to), count = 1 + tracks.length;
  const { buf, startsAt } = await render(e => {
    e.syncSong(cutSong(song, to));
    if (tracks.length) e.copyTracks(tracks);
    e.transport.seek(from);
    e.transport.play(0, to);
  }, seconds + START, o, 2 * count);
  return pairsOf(buf, count, Math.round(startsAt * o.sampleRate), Math.max(1, Math.round(seconds * o.sampleRate)));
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
 * as no note is played, with all that can rest resting. times: how often it is timed. The lowest counts, as whatever else the computer does can
 * only make one longer.
 */
const costOf = (patch: Patch, sampleRate: number, times = 1, resting = false) => inTurn(async () => {
  const pauses = 'suspend' in OfflineAudioContext.prototype;
  /** Renders some seconds, pausing at some moments of it, and returns when it began, came to each, and ended, in ms. */
  const time = async (seconds: number, at: readonly number[] = []) => {
    const { ctx, engine } = await offlineEngine(e => { if (!resting) e.neverRest(); rack(patch)(e); }, seconds, sampleRate);
    const marks = [performance.now()];
    for (const t of at) void ctx.suspend(t).then(() => { marks.push(performance.now()); void ctx.resume(); });
    await ctx.startRendering();
    marks.push(performance.now());
    engine.dispose();
    return marks;
  };
  const probes: number[] = [];
  if (pauses) {
    // All in one render: each takes an audio context, with a thread and memory of its own, of which a tablet has little
    const [, ...marks] = await time(WARM_UP + times * PROBE, Array.from({ length: times }, (_, i) => WARM_UP + i * PROBE));
    for (let i = 0; i < times; i++) probes.push(marks[i + 1] - marks[i]);
  } else {
    // Firefox cannot pause a render: the warm-up is timed by itself, and taken away
    const took = async (seconds: number) => { const [from, to] = await time(seconds); return to - from; };
    for (let i = 0; i < times; i++) probes.push(Math.max(0, await took(WARM_UP + PROBE) - await took(WARM_UP)));
  }
  return Math.min(...probes) / 1000 / PROBE;
});

/** How often a sure figure is timed. */
const STEADY = 2;

/**
 * Roughly how much of the computer's real-time audio budget the patch uses: 0.25 means a quarter. It
 * times a short offline render of the whole patch, so it measures the same audio code the live sound runs.
 * steady: times it twice, for a surer figure.
 */
export async function measureLoad(patch: Patch, sampleRate: number, steady = false) {
  return costOf(patch, sampleRate, steady ? STEADY : 1);
}

/** How long each part of a rack is computed before it is timed, in seconds: its code is fast by then. */
const PART_WARM_UP = 0.25;

/**
 * The load of parts of a rack, such as the tracks of a song, each by itself with every voice sounding. One audio context plays the whole rack, which loads and warms up all code, and
 * then one part after another.
 */
export function measureParts(whole: Patch, parts: readonly Patch[], sampleRate: number): Promise<number[]> {
  // Firefox cannot pause a render to change what plays
  if (!('suspend' in OfflineAudioContext.prototype)) return parts.reduce<Promise<number[]>>(async (done, p) => [...await done, await measureLoad(p, sampleRate)], Promise.resolve([]));
  return inTurn(async () => {
    const { ctx, engine } = await offlineEngine(e => { e.neverRest(); rack(whole)(e); }, WARM_UP + parts.length * (PART_WARM_UP + PROBE), sampleRate);
    const out: number[] = [];
    let began = 0, failed: { error: unknown } | undefined;
    const at = (t: number, does: () => void | Promise<void>) => void ctx.suspend(t).then(does).catch(error => { failed ??= { error }; }).finally(() => ctx.resume());
    parts.forEach((p, i) => {
      const from = WARM_UP + i * (PART_WARM_UP + PROBE);
      at(from, async () => {
        if (i) out.push(performance.now() - began);
        // Emptied first, as modules of two parts may have the same id
        engine.sync({ modules: [], cables: [] });
        rack(p)(engine);
        await engine.settled();
      });
      at(from + PART_WARM_UP, () => { began = performance.now(); });
    });
    await ctx.startRendering();
    out.push(performance.now() - began);
    engine.dispose();
    if (failed) throw failed.error;
    return out.map(ms => ms / 1000 / PROBE);
  });
}

/** The load of a patch with every voice sounding, and with all that can rest resting, as while no note plays. */
export async function measureLoadRange(patch: Patch, sampleRate: number): Promise<LoadRange> {
  return { most: await costOf(patch, sampleRate, STEADY), least: await costOf(patch, sampleRate, STEADY, true) };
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
